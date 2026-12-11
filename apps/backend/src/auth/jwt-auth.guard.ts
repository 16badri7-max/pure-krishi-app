import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly supabaseService: SupabaseService) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const result = await super.canActivate(context);
      if (result) return true;
    } catch {
      // Fall through to verify native Supabase Access Tokens server-side
    }

    const request = context.switchToHttp().getRequest();
    const authHeader: string = request.headers?.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      throw new UnauthorizedException('Authentication token required');
    }

    const anonClient = this.supabaseService.createAnonClient();
    if (!anonClient) {
      throw new UnauthorizedException('Invalid or expired session token');
    }

    const { data, error } = await anonClient.auth.getUser(token);
    if (error || !data?.user) {
      throw new UnauthorizedException('Invalid or expired Supabase session');
    }

    const userClient = this.supabaseService.getClientForUser(token);
    const { data: profile } = userClient
      ? await userClient
          .from('profiles')
          .select('role, name, status, phone, organization, location')
          .eq('id', data.user.id)
          .maybeSingle()
      : { data: null };

    if (profile?.status === 'suspended') {
      throw new ForbiddenException('Account suspended. Contact Super Administrator.');
    }

    const authoritativeRole = profile?.role || 'customer';
    request.user = {
      userId: data.user.id,
      email: data.user.email,
      name: profile?.name || data.user.email,
      role: authoritativeRole,
      status: profile?.status || 'active',
      sbToken: token,
    };

    return true;
  }
}
