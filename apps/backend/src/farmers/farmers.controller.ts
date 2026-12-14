import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { FarmersService } from './farmers.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('farmers')
export class FarmersController {
  constructor(private readonly farmersService: FarmersService) {}

  @Get()
  findAll() {
    return this.farmersService.findAll();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Get('me/workspace')
  getMyWorkspace(@Req() req: any) {
    return this.farmersService.getWorkspace(req.user.userId, req.user.email, req.user.sbToken);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.farmersService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin')
  @Post('register-profile')
  registerProfile(@Body() body: any, @Req() req: any) {
    return this.farmersService.upsertFarmerProfile(body, req.user.userId, req.user.email, req.user.sbToken);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin')
  @Post('farms')
  createFarm(@Body() body: any, @Req() req: any) {
    return this.farmersService.createFarm(body, req.user.userId, req.user.sbToken);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin')
  @Post('crops')
  createCrop(@Body() body: any, @Req() req: any) {
    return this.farmersService.createCrop(body, req.user.userId, req.user.sbToken);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin')
  @Post('harvest-batches')
  createHarvestBatch(@Body() body: any, @Req() req: any) {
    return this.farmersService.createHarvestBatch(body, req.user.userId, req.user.sbToken);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin')
  @Post('allocations')
  commitAllocation(@Body() body: any, @Req() req: any) {
    return this.farmersService.commitAllocation(body, req.user.userId, req.user.sbToken);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Post('expert-reviews')
  submitExpertReview(@Body() body: any, @Req() req: any) {
    return this.farmersService.submitExpertReview(body, req.user.userId, req.user.sbToken);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('farmer', 'super_admin', 'operations_admin')
  @Post('stock-submissions')
  submitStock(@Body() body: any, @Req() req: any) {
    return this.farmersService.submitStock(body, req.user.userId, req.user.sbToken);
  }
}
