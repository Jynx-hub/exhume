import { type NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import { getIndex } from '../../../../lib/uspto/singleton';
import { generateAutopsy } from '../../../../lib/agent/autopsy';
import { AutopsyReportSchema } from '../../../../lib/agent/schema';

function autopsyPath(id: string): string {
  return path.resolve(process.cwd(), 'data', 'autopsies', `${id}.json`);
}

function readExistingAutopsy(id: string): unknown | null {
  const p = autopsyPath(id);
  if (!fs.existsSync(p)) return null;
  try {
    const raw = fs.readFileSync(p, 'utf-8');
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeAutopsy(id: string, report: unknown): void {
  const dir = path.resolve(process.cwd(), 'data', 'autopsies');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(autopsyPath(id), JSON.stringify(report, null, 2), 'utf-8');
}

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, ctx: RouteContext): Promise<NextResponse> {
  const { id } = await ctx.params;
  const decodedId = decodeURIComponent(id);

  const url = new URL(req.url);
  const regenerate = url.searchParams.get('regenerate') === 'true';

  // Load patent from index
  let index: Awaited<ReturnType<typeof getIndex>>;
  try {
    index = await getIndex();
  } catch {
    return NextResponse.json({ error: 'Index unavailable.' }, { status: 500 });
  }

  const patent = await index.get(decodedId);
  if (!patent) {
    return NextResponse.json({ error: `Patent ${decodedId} not found.` }, { status: 404 });
  }

  // Return existing autopsy unless regenerate is requested
  if (!regenerate) {
    const existing = readExistingAutopsy(decodedId);
    if (existing !== null) {
      const parsed = AutopsyReportSchema.safeParse(existing);
      if (parsed.success) {
        return NextResponse.json(parsed.data);
      }
    }
  }

  // Generate
  try {
    const report = await generateAutopsy(patent);
    writeAutopsy(decodedId, report);
    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Autopsy generation failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
