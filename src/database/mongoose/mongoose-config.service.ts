import { Injectable } from '@nestjs/common';
import {
  MongooseModuleOptions,
  MongooseOptionsFactory,
} from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import mongoose, { Connection } from 'mongoose';

@Injectable()
export class MongooseConfigService implements MongooseOptionsFactory {
  constructor(private config: ConfigService) {}

  createMongooseOptions():
    | MongooseModuleOptions
    | Promise<MongooseModuleOptions> {
    const uri = this.config.get('DATABASE.URI');

    return {
      uri,
      connectionFactory: (connection: Connection) => {
        console.log('[MongoDB] 🛠️ connectionFactory called');
        connection.on('connected', () => {
          console.log('[MongoDB] ✅ Connected to database');
        });

        connection.on('error', (err) => {
          console.error('[MongoDB] ❌ Connection error:', err);
        });

        connection.on('disconnected', () => {
          console.warn('[MongoDB] ⚠️ Disconnected from database');
        });

        return connection;
      },
    };
  }
}
