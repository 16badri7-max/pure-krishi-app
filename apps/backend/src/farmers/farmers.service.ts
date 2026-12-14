import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class FarmersService {
  private farmers = [
    { id: 'fmr-01', name: 'Ramesh Patil', location: 'Dindori, Nashik, Maharashtra', farm: 'Godavari Bio-Dynamic Orchards', verified: true, crops: ['Tomatoes', 'Onions'] },
    { id: 'fmr-02', name: 'Basavaraj Gowda', location: 'Mandya, Karnataka', farm: 'Kaveri Green Springs Farm', verified: true, crops: ['Spinach', 'Cucumbers'] },
    { id: 'fmr-03', name: 'Srinivasa Rao', location: 'Tenali, Guntur, Andhra Pradesh', farm: 'Krishna Delta Natural Acres', verified: true, crops: ['Rice', 'Turmeric'] },
    { id: 'fmr-04', name: 'Kuldeep Negi', location: 'Theog, Shimla, Himachal Pradesh', farm: 'Himalayan Highs Apple Estate', verified: true, crops: ['Apples', 'Walnuts'] },
  ];
  private stockSubmissions: any[] = [];

  constructor(private readonly supabaseService: SupabaseService) {}

  async findAll() {
    const client = this.supabaseService.getClient();
    if (client) {
      const { data, error } = await client.from('farmers').select('*').order('created_at', { ascending: false });
      if (!error && data) return data;
    }
    return this.farmers;
  }

  async findOne(id: string) {
    const client = this.supabaseService.getClient();
    if (client) {
      const { data } = await client.from('farmers').select('*').eq('id', id).maybeSingle();
      if (data) return data;
    }
    return this.farmers.find(f => f.id === id);
  }

  private async resolveFarmerId(client: any, userId: string): Promise<string | null> {
    const { data } = await client
      .from('farmers')
      .select('id, marketplace_enabled')
      .eq('profile_id', userId)
      .maybeSingle();
    return data?.id || null;
  }

  async getWorkspace(userId: string, email: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) {
      return { farmer: null, farms: [], crops: [], harvestBatches: [], productSubmissions: [], stockSubmissions: [], demands: [], allocations: [], expertReviews: [], notifications: [] };
    }

    let { data: farmer } = await client
      .from('farmers')
      .select('*')
      .eq('profile_id', userId)
      .maybeSingle();

    if (!farmer && email) {
      const byEmail = await client.from('farmers').select('*').eq('email', email.toLowerCase()).maybeSingle();
      farmer = byEmail.data;
    }

    const farmerId = farmer?.id;
    const [farmsRes, cropsRes, batchesRes, subRes, stkRes, reqRes, allocRes, expRes, notifRes] = await Promise.all([
      farmerId ? client.from('farms').select('*').eq('farmer_id', farmerId).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      farmerId ? client.from('crops').select('*').eq('farmer_id', farmerId).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      farmerId ? client.from('harvest_batches').select('*').eq('farmer_id', farmerId).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      client.from('farmer_product_submissions').select('*').order('created_at', { ascending: false }),
      client.from('stock_submissions').select('*').order('created_at', { ascending: false }),
      client.from('buyer_requirements').select('*, buyers(business_name), buyer_requirement_items(*)').order('created_at', { ascending: false }),
      farmerId ? client.from('farmer_allocations').select('*').eq('farmer_id', farmerId).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      client.from('expert_reviews').select('*').order('created_at', { ascending: false }),
      client.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
    ]);

    return {
      farmer,
      farms: farmsRes.data || [],
      crops: cropsRes.data || [],
      harvestBatches: batchesRes.data || [],
      productSubmissions: subRes.data || [],
      stockSubmissions: stkRes.data || [],
      demands: reqRes.data || [],
      allocations: allocRes.data || [],
      expertReviews: expRes.data || [],
      notifications: notifRes.data || [],
    };
  }

  async upsertFarmerProfile(body: any, userId: string, email: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');

    const { data: existing } = await client
      .from('farmers')
      .select('*')
      .eq('profile_id', userId)
      .maybeSingle();
    if (existing) return existing;

    const { data, error } = await client
      .from('farmers')
      .insert({
        profile_id: userId,
        name: body.name || email.split('@')[0],
        phone: body.phone || '+91 90000 00000',
        email: (body.email || email).toLowerCase(),
        village: body.village || 'Dindori',
        district: body.district || 'Nashik',
        state: body.state || 'Maharashtra',
        total_acres: Number(body.totalAcres ?? 4),
        farming_practices: body.farmingPractices || 'Certified Organic (NPOP)',
        main_crops: Array.isArray(body.mainCrops) ? body.mainCrops : ['Vegetables'],
        verification_status: 'pending',
        account_status: 'pending',
        marketplace_enabled: true,
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async createFarm(body: any, userId: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');
    const farmerId = body.farmerId || (await this.resolveFarmerId(client, userId));
    if (!farmerId) throw new BadRequestException('Farmer profile not found for this user');

    const { data, error } = await client
      .from('farms')
      .insert({
        farmer_id: farmerId,
        farm_name: body.farmName,
        village: body.village || 'Dindori',
        district: body.district || 'Nashik',
        state: body.state || 'Maharashtra',
        total_land_area_acres: Number(body.totalLandAreaAcres ?? body.cultivatedAreaAcres ?? 5),
        cultivated_area_acres: Number(body.cultivatedAreaAcres ?? 4),
        ownership_type: body.ownershipType || 'Owned',
        water_source: body.waterSource || 'Borewell',
        farming_practice: body.farmingPractice || 'Certified Organic',
        soil_type: body.soilType || 'Black Cotton Soil',
        soil_ph: body.soilPh != null ? Number(body.soilPh) : null,
        organic_carbon_percentage:
          body.organicCarbonPercentage != null ? Number(body.organicCarbonPercentage) : null,
        soil_test_lab: body.soilTestLab || null,
        soil_test_date: body.soilTestDate || null,
        soil_npk_summary: body.soilNpkSummary || null,
        soil_test_notes: body.soilTestNotes || null,
        verification_status: 'Pending Verification',
        latitude: Number(body.latitude ?? 19.9975),
        longitude: Number(body.longitude ?? 73.7898),
        photos: Array.isArray(body.photos) ? body.photos : [],
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async createCrop(body: any, userId: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');
    const farmerId = body.farmerId || (await this.resolveFarmerId(client, userId));
    if (!farmerId) throw new BadRequestException('Farmer profile not found');

    let farmId = body.farmId;
    if (!farmId) {
      const { data: firstFarm } = await client
        .from('farms')
        .select('id')
        .eq('farmer_id', farmerId)
        .limit(1)
        .maybeSingle();
      farmId = firstFarm?.id;
    }
    if (!farmId) throw new BadRequestException('Register at least one farm parcel before adding crops');

    const { data, error } = await client
      .from('crops')
      .insert({
        farm_id: farmId,
        farmer_id: farmerId,
        crop_name: body.cropName,
        variety: body.variety || 'Traditional',
        category: body.category || 'Vegetables',
        cultivated_acres: Number(body.cultivatedAcres ?? 2),
        sowing_date: body.sowingDate || new Date().toISOString().split('T')[0],
        expected_harvest_date:
          body.expectedHarvestDate || new Date(Date.now() + 60 * 86400 * 1000).toISOString().split('T')[0],
        expected_yield_kg: Number(body.expectedYieldKg ?? 1000),
        growth_stage: body.growthStage || 'Vegetative',
        surplus_kg: Number(body.surplusKg ?? body.expectedYieldKg ?? 1000),
        health_status: body.healthStatus || 'Good',
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async createHarvestBatch(body: any, userId: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');
    const farmerId = body.farmerId || (await this.resolveFarmerId(client, userId));
    if (!farmerId) throw new BadRequestException('Farmer profile not found');

    let farmId = body.farmId;
    if (!farmId) {
      const { data: firstFarm } = await client
        .from('farms')
        .select('id')
        .eq('farmer_id', farmerId)
        .limit(1)
        .maybeSingle();
      farmId = firstFarm?.id;
    }
    if (!farmId) throw new BadRequestException('Farm parcel required to log harvest batch');

    const { data, error } = await client
      .from('harvest_batches')
      .insert({
        farmer_id: farmerId,
        farm_id: farmId,
        crop_name: body.cropName,
        harvest_date: body.harvestDate || new Date().toISOString().split('T')[0],
        harvest_quantity: Number(body.harvestQuantity ?? 0),
        unit: body.unit || 'kg',
        expected_grade: body.expectedGrade || 'Grade A Premium',
        storage_requirements: body.storageRequirements || '',
        photos: Array.isArray(body.photos) ? body.photos : [],
        assigned_warehouse_id: body.assignedWarehouseId || null,
        status: 'Harvested',
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async commitAllocation(body: any, userId: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');
    const { data: farmer } = await client
      .from('farmers')
      .select('id, marketplace_enabled')
      .eq('profile_id', userId)
      .maybeSingle();
    if (!farmer) throw new BadRequestException('Farmer profile not found');
    if (farmer.marketplace_enabled === false) {
      throw new ForbiddenException('Supplier marketplace access is disabled by Admin.');
    }

    const { data, error } = await client
      .from('farmer_allocations')
      .insert({
        requirement_item_id: body.requirementItemId,
        crop_record_id: body.cropRecordId || null,
        farmer_id: farmer.id,
        allocated_quantity_kg: Number(body.allocatedQuantityKg ?? 0),
        target_harvest_date: body.targetHarvestDate || new Date(Date.now() + 7 * 86400 * 1000).toISOString().split('T')[0],
        estimated_delivery_date: body.estimatedDeliveryDate || new Date(Date.now() + 10 * 86400 * 1000).toISOString().split('T')[0],
        status: 'Confirmed',
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async submitExpertReview(body: any, userId: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');
    const farmerId = body.farmerId || (await this.resolveFarmerId(client, userId));

    // Notice: works even if farmer is not an approved supplier (AI Assistant independence!)
    const { data, error } = await client
      .from('expert_reviews')
      .insert({
        farmer_id: farmerId,
        farmer_name: body.farmerName || 'Farmer',
        farmer_phone: body.farmerPhone || '+91 90000 00000',
        crop_name: body.cropName || 'General Crop',
        question: body.question,
        ai_suggested_answer: body.aiSuggestedAnswer || 'Pending agronomist evaluation.',
        confidence_score: Number(body.confidenceScore ?? 65),
        status: 'Pending Review',
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async submitStock(body: any, userId: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (client) {
      const { data: farmer } = await client
        .from('farmers')
        .select('id, marketplace_enabled')
        .eq('profile_id', userId)
        .maybeSingle();
      if (farmer && farmer.marketplace_enabled === false) {
        throw new ForbiddenException('Commercial supply submissions are disabled for this account.');
      }
      const { data, error } = await client
        .from('stock_submissions')
        .insert({
          farmer_id: body.farmerId || farmer?.id || null,
          submitted_by: userId,
          farmer_name: body.farmerName || 'Farmer',
          product_id: body.productId || null,
          warehouse_id: body.warehouseId || null,
          harvest_batch_id: body.harvestBatchId || null,
          product_name: body.productName,
          submitted_quantity: Number(body.submittedQuantity || 0),
          unit: body.unit || 'kg',
          harvest_date: body.harvestDate || new Date().toISOString().split('T')[0],
          expected_grade: body.expectedGrade || 'Grade A Premium',
          notes: body.notes || '',
          status: 'pending',
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    const created = { ...body, id: `stk-${Date.now()}`, status: 'pending', createdAt: new Date().toISOString() };
    this.stockSubmissions.unshift(created);
    return created;
  }
}
