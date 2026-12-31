/**
 * Creates an admin account and adds ₹10 to the wallet, both or neither.
 * See "Create an admin account" in README.md.
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import {
  getConnectionToken,
  getModelToken,
  MongooseModule,
} from '@nestjs/mongoose';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Connection, Model } from 'mongoose';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import configuration from 'src/config/configuration';
import { normalizeEmail } from 'src/core/security/security.utils';
import { DatabaseModule } from 'src/database/mongoose/mongoose.module';
import { CreateUserDto } from 'src/modules/user/dto/user.dto';
import { USER_MODEL, UserSchema } from 'src/modules/user/entitiy/user.entity';
import { UserRole } from 'src/modules/user/enum/user-role.enum';
import { UserService } from 'src/modules/user/user.service';
import {
  WALLET_MODEL,
  WalletDocument,
  WalletSchema,
} from 'src/modules/wallet/entity/wallet.entity';

const WALLET_CREDIT = 10; // rupees

// Not AppModule: that would also start the cron jobs, queues and alert emails.
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath:
        process.env.NODE_ENV == 'development'
          ? '.development.env'
          : '.production.env',
      expandVariables: true,
      load: configuration,
    }),
    DatabaseModule,
    MongooseModule.forFeature([
      { name: USER_MODEL, schema: UserSchema },
      { name: WALLET_MODEL, schema: WalletSchema },
    ]),
  ],
  providers: [UserService],
})
class CreateAdminModule {}

type AdminInput = Pick<
  CreateUserDto,
  'fullName' | 'email' | 'phoneNumber' | 'password'
>;

export async function createAdmin(
  userService: UserService,
  walletModel: Model<WalletDocument>,
  input: AdminInput,
) {
  const dto = plainToInstance(CreateUserDto, {
    ...input,
    email: normalizeEmail(input.email),
    role: UserRole.ADMIN,
  });
  const errors = await validate(dto);
  if (errors.length > 0) {
    throw new Error(
      errors.flatMap((e) => Object.values(e.constraints ?? {})).join('\n'),
    );
  }

  let wallet: WalletDocument;
  const user = await userService.register(dto, async (created, session) => {
    // The app has one wallet and always uses the first it finds, so never add
    // a second: credit the existing one, or create it on a new database.
    wallet = await walletModel.findOneAndUpdate(
      {},
      {
        $inc: { currentBalance: WALLET_CREDIT },
        $setOnInsert: { user: created._id, isActive: true },
      },
      { new: true, upsert: true, session },
    );
  });
  return { user, wallet };
}

/** Asks for whatever was not given as an option. The password is not shown. */
async function readInput(): Promise<AdminInput> {
  const { values } = parseArgs({
    options: {
      name: { type: 'string' },
      email: { type: 'string' },
      phone: { type: 'string' },
    },
  });

  const ask = async (question: string, hidden = false) => {
    if (!process.stdin.isTTY) {
      throw new Error(`Missing: ${question}. Run this in a terminal.`);
    }
    const output = hidden
      ? new Writable({ write: (_chunk, _encoding, done) => done() })
      : process.stdout;
    if (hidden) process.stdout.write(`${question}: `);
    const prompt = createInterface({
      input: process.stdin,
      output,
      terminal: true,
    });
    const cancelled = new AbortController();
    prompt.on('SIGINT', () => cancelled.abort());
    try {
      return await prompt.question(`${question}: `, {
        signal: cancelled.signal,
      });
    } catch (error) {
      throw cancelled.signal.aborted ? new Error('Cancelled') : error;
    } finally {
      prompt.close();
      if (hidden) process.stdout.write('\n');
    }
  };

  const fullName = (values.name ?? (await ask('Full name'))).trim();
  const email = values.email ?? (await ask('Email'));
  const phoneNumber = values.phone ?? (await ask('Mobile number'));
  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    password = await ask('Password (at least 8 characters)', true);
    if (password !== (await ask('Repeat password', true))) {
      throw new Error('The passwords do not match');
    }
  }
  return { fullName, email, phoneNumber, password };
}

async function main() {
  const input = await readInput();
  const app = await NestFactory.createApplicationContext(CreateAdminModule, {
    logger: ['error', 'warn'],
    abortOnError: false,
  });
  try {
    const { host, name } = app.get<Connection>(getConnectionToken());
    console.log(`Database: ${name} on ${host}`);
    // Let the unique indexes finish building; UserService reports a failure.
    await app
      .get(getModelToken(USER_MODEL))
      .init()
      .catch(() => undefined);
    const { user, wallet } = await createAdmin(
      app.get(UserService),
      app.get(getModelToken(WALLET_MODEL)),
      input,
    );
    console.log(`Admin created: ${user.email} (${user._id})`);
    console.log(
      `Added ₹${WALLET_CREDIT} to the wallet. Balance: ₹${wallet.currentBalance}`,
    );
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Admin not created: ${error.message}`);
    process.exitCode = 1;
  });
}
