import { NextResponse } from 'next/server';
import { getStudentFromCookie } from '@/lib/authSession';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { decryptPii } from '@/lib/piiCrypto';

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export async function GET() {
  try {
    const session = await getStudentFromCookie();
    if (!session) {
      return NextResponse.json({ student: null });
    }

    const supabase = getSupabaseAdmin();
    const { data: row } = await supabase
      .from('students')
      .select('nim, email, full_name, study_program, phone, contact_email')
      .eq('nim', session.nim)
      .maybeSingle();

    const name = decryptPii(row?.full_name) || session.name;
    const phone = decryptPii(row?.phone) || undefined;
    const contactEmail = decryptPii(row?.contact_email) || undefined;

    const res = NextResponse.json({
      student: {
        nim: row?.nim || session.nim,
        email: row?.email || session.email,
        contactEmail,
        name,
        studyProgram: row?.study_program || session.studyProgram || undefined,
        phone,
        initials: makeInitials(name),
      },
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch {
    return NextResponse.json({ student: null });
  }
}
