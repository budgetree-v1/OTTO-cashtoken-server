// import { Queue } from 'bullmq';
// import { InjectQueue } from '@nestjs/bullmq';
// import { Injectable } from '@nestjs/common';
// // import { IAppointment } from './appointment.interface';

// @Injectable()
// class AppointmentQueue {
//   constructor(@InjectQueue('appointment-ping') private readonly mq: Queue) {}

//   async createAppointment(payload: { appointment: any; intakeForm: string[] }) {
//     await this.mq.add('create_appointment', payload, {
//       priority: 1, // High priority for this job
//       delay: 5000, // Delay for 5 seconds
//       attempts: 3, // Retry 3 times on failure
//       backoff: { type: 'exponential', delay: 2000 }, // Exponential backoff with 2-second delay
//       removeOnComplete: true, // Remove after completion
//       //   timeout: 30000, // Timeout after 30 seconds
//     });
//   }
// }

// export default AppointmentQueue;
