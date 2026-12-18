import { NextResponse } from 'next/server';
import { getStaffFromCookie } from '@/lib/authSession';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export async function GET() {
  try {
    const session = await getStaffFromCookie();
    if (!session?.staffId) {
      return NextResponse.json({ staff: null });
    }

    const supabase = getSupabaseAdmin();
    const { data: row } = await supabase
      .from('staff_users')
      .select('id, email, full_name, role, is_active')
      .eq('id', session.staffId)
      .maybeSingle();

    if (!row || !row.is_active) {
      return NextResponse.json({ staff: null });
    }

    const roleLabel =
      row.role === 'manager' ? 'Admin / Manajer RUDIS' : 'Staff Sirkulasi • Lt. 9';

    const res = NextResponse.json({
      staff: {
        id: row.id,
        name: row.full_name,
        role: roleLabel,
        roleCode: row.role,
        email: row.email,
        initials: makeInitials(row.full_name),
      },
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch {
    return NextResponse.json({ staff: null });
  }
}
