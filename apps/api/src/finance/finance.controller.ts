import { Body, Controller, Get, Ip, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { parse } from '../common/validate';
import { EXPENSE_CATEGORIES } from './finance.math';
import { FinanceService } from './finance.service';

const expenseSchema = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.enum(EXPENSE_CATEGORIES),
  vendor: z.string().trim().max(120).optional(),
  amountMinor: z.number(),
  projectId: z.number().int().positive().optional(),
  note: z.string().trim().max(500).optional(),
});

type AdminReq = Request & { adminUser?: string };

/** Quote and invoice lists for the sales screens. */
@Controller('admin/sales')
@UseGuards(AdminGuard)
export class FinanceSalesController {
  constructor(private readonly finance: FinanceService) {}

  @Get('quotes')
  quotes(@Query('status') status?: string) {
    return this.finance.listQuotes(status);
  }

  @Get('invoices')
  invoices(@Query('status') status?: string) {
    return this.finance.listInvoices(status);
  }
}

/** Expenses, profitability and exports. */
@Controller('admin/finance')
@UseGuards(AdminGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('expenses')
  expenses(@Query('from') from?: string, @Query('to') to?: string, @Query('category') category?: string) {
    return this.finance.listExpenses({ from, to, category });
  }

  @Post('expenses')
  addExpense(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    return this.finance.addExpense(req.adminUser as string, ip, parse(expenseSchema, body));
  }

  @Get('profitability')
  profitability(@Query('months') months?: string) {
    const n = Math.min(Math.max(parseInt(months ?? '12', 10) || 12, 1), 24);
    return this.finance.profitability(new Date(), n);
  }

  @Get('export')
  export(@Query('name') name = '') {
    return this.finance.exportCsv(name);
  }
}
