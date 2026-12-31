import { Body, Controller, Get, Param, Put, Post, Req, UseGuards } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  findAll(@Req() req: any) {
    return this.ordersService.findAll(req.user);
  }

  @Post()
  create(@Body() body: any, @Req() req: any) {
    return this.ordersService.create(body, req.user);
  }

  @Get('feedback')
  listMyFeedback(@Req() req: any) {
    return this.ordersService.listCustomerFeedback(req.user);
  }

  @Post('feedback')
  createFeedback(@Body() body: any, @Req() req: any) {
    return this.ordersService.createCustomerFeedback(body, req.user);
  }

  @Post(':id/cancel-request')
  requestCancel(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.ordersService.requestOrderCancellation(id, body, req.user);
  }

  @Post('bulk')
  createBulkOrder(@Body() body: any, @Req() req: any) {
    return this.ordersService.createBulkOrder(body, req.user);
  }

  @Post('bulk-quote')
  createBulkQuote(@Body() body: any, @Req() req: any) {
    return this.ordersService.createBulkQuote(body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner')
  @Put(':id/status')
  updateStatus(@Param('id') id: string, @Body('status') status: string, @Req() req: any) {
    return this.ordersService.updateStatus(id, status, req.user.userId, req.user.sbToken);
  }
}
