import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let statusCode: number;
    let message: string;
    let error: string;

    switch (exception.code) {
      case 'P2002': {
        // Unique constraint violation
        statusCode = HttpStatus.CONFLICT;
        const target = (exception.meta?.target as string[]) || [];
        const fields = target.join(', ');
        message = fields
          ? `Unique constraint violation on field(s): ${fields}`
          : 'Unique constraint violation';
        error = 'Conflict';
        break;
      }

      case 'P2025': {
        // Record not found
        statusCode = HttpStatus.NOT_FOUND;
        const cause = exception.meta?.cause as string;
        message = cause || 'Record not found';
        error = 'Not Found';
        break;
      }

      case 'P2003': {
        // Foreign key constraint violation
        statusCode = HttpStatus.BAD_REQUEST;
        const fieldName = exception.meta?.field_name as string;
        message = fieldName
          ? `Foreign key constraint failed on field: ${fieldName}`
          : 'Foreign key constraint failed';
        error = 'Bad Request';
        break;
      }

      case 'P2014': {
        // Required relation violation
        statusCode = HttpStatus.BAD_REQUEST;
        message = 'Required relation violation';
        error = 'Bad Request';
        break;
      }

      default: {
        statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
        message = `Database error: ${exception.message}`;
        error = 'Internal Server Error';
        break;
      }
    }

    response.status(statusCode).json({
      statusCode,
      message,
      error,
      timestamp: new Date().toISOString(),
    });
  }
}
