import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api-errors";
import { Prisma, type QcResult, type QcSeverity } from "@prisma/client";
import { canManageCatalog, getSessionUser, loadEditableInspection } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/storage/keys";
import { deleteFile, getPresignedReadUrl } from "@/lib/storage/r2";
import { COMPANY_AQL, evalItem, parseAql } from "@/lib/qc/aql";
import { autoResult, itemResult } from "@/lib/qc/checklist";
import { FINAL_GROUPS } from "@/lib/qc/config";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

// Cả phiếu như điện thoại cần để mở và làm tiếp (khi phiếu làm ở máy khác).
// Ảnh không gửi kèm file — chỉ kèm link xem có thời hạn (2 giờ).
async function handleGET(_request: Request, { params }: Ctx) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Sai mã phiếu." }, { status: 400 });
  const access = await loadEditableInspection(me, id);
  if (access === "missing") return NextResponse.json({ error: "Không tìm thấy phiếu." }, { status: 404 });
  if (access === "forbidden") return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const i = await prisma.qcInspection.findUniqueOrThrow({
    where: { id },
    include: {
      customer: true,
      items: { orderBy: { seq: "asc" }, include: { defects: true, supplier: true } },
      photos: true,
      reports: true,
    },
  });
  const expiresIn = 7200;
  const photos = await Promise.all(
    i.photos.map(async (p) => ({
      id: p.id,
      itemId: p.itemId,
      defectId: p.defectId,
      groupKey: p.groupKey,
      slot: p.slot,
      labelVi: p.labelVi ?? "",
      labelEn: p.labelEn ?? "",
      r2Key: p.r2Key,
      width: p.width ?? 0,
      height: p.height ?? 0,
      takenAt: (p.takenAt ?? p.createdAt).getTime(),
      url: await getPresignedReadUrl({ key: p.r2Key, expiresIn }),
    })),
  );
  const cl = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, Record<string, unknown>>) : {});

  return NextResponse.json({
    inspection: {
      id: i.id,
      code: i.code,
      type: "FINAL",
      status: i.status,
      customerCode: i.customer?.code ?? "",
      sales: i.customer?.sales ?? "",
      orderNo: i.orderNo ?? "",
      piNo: i.piNo ?? "",
      inspectionDate: i.inspectionDate.toISOString().slice(0, 10),
      inspectorIds: i.inspectorIds,
      totalQty: i.totalQty,
      packedPct: i.packedPct == null ? null : Number(i.packedPct),
      resultOverride: i.resultOverride,
      aql: parseAql({ level: i.aqlLevel, cr: i.aqlCr, ma: i.aqlMa, mi: i.aqlMi }) ?? undefined,
      remarksVi: i.remarksVi ?? "",
      createdById: i.createdById,
      createdAt: i.createdAt.getTime(),
      items: i.items.map((it) => ({
        id: it.id,
        itemNo: it.itemNo,
        description: it.description ?? "",
        lotQty: it.lotQty,
        supplierName: it.supplier?.name ?? "",
        cartonSize: it.cartonSize ?? "",
        sampleCartons: it.sampleCartons,
        noteVi: it.noteVi ?? "",
        spec: cl(it.checklist).spec ?? {},
        measures: cl(it.checklist).measures ?? {},
        checks: cl(it.checklist).checks ?? {},
        defects: it.defects.map((d) => ({
          id: d.id,
          defectTypeId: d.defectTypeId,
          code: d.code ?? "",
          nameVi: d.nameVi ?? "",
          nameEn: d.nameEn ?? "",
          severity: d.severity,
          qty: d.qty,
          noteVi: d.noteVi ?? "",
        })),
      })),
      reports: Object.fromEntries(i.reports.map((r) => [r.lang.toLowerCase(), r.r2Key])),
      updatedAt: i.updatedAt.toISOString(),
    },
    photos,
    urlExpiresAt: Date.now() + (expiresIn - 300) * 1000,
  });
}

const SEVERITIES = new Set(["CR", "MA", "MI"]);
const RESULTS = new Set(["PASS", "FAIL", "PENDING"]);
const CHECKS = new Set(["PASS", "FAIL", "NA"]);
const GROUP_KEYS = new Set(FINAL_GROUPS.map((g) => g.k));

// { nhóm: [số | null] } — chỉ nhận nhóm có thật, tối đa 50 số mỗi nhóm.
function keyedNums(v: unknown) {
  const out: Record<string, (number | null)[]> = {};
  if (v && typeof v === "object")
    for (const [k, a] of Object.entries(v as Record<string, unknown>))
      if (GROUP_KEYS.has(k) && Array.isArray(a))
        out[k] = a.slice(0, 50).map((x) => (typeof x === "number" && Number.isFinite(x) ? x : null));
  return out;
}
function keyedChecks(v: unknown) {
  const out: Record<string, "PASS" | "FAIL" | "NA"> = {};
  if (v && typeof v === "object")
    for (const [k, c] of Object.entries(v as Record<string, unknown>))
      if (GROUP_KEYS.has(k) && CHECKS.has(c as string)) out[k] = c as "PASS" | "FAIL" | "NA";
  return out;
}

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const optStr = (v: unknown, max = 500) => str(v, max) || null;
const optInt = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  // Cột số nguyên của Postgres tối đa ~2,1 tỉ — chặn trước để số gõ nhầm không làm hỏng cả lượt lưu.
  return Number.isFinite(n) ? Math.min(2_000_000_000, Math.max(0, Math.round(n))) : null;
};
const optNum = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

// Đọc và làm sạch dữ liệu phiếu do điện thoại gửi lên. Trả về chuỗi lỗi nếu sai.
function parseBody(id: string, b: Record<string, unknown>) {
  if (b.id !== id) return "Mã phiếu không khớp.";
  const code = str(b.code, 40);
  if (!code) return "Thiếu mã phiếu.";
  const date = str(b.inspectionDate, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Ngày kiểm không hợp lệ.";
  if (!Array.isArray(b.items)) return "Thiếu danh sách mã hàng.";

  const items = [];
  for (const [seq, raw] of (b.items as Record<string, unknown>[]).entries()) {
    if (!isUuid(raw?.id)) return "Mã hàng có id không hợp lệ.";
    if (!Array.isArray(raw.defects)) return "Thiếu danh sách lỗi.";
    const defects = [];
    for (const d of raw.defects as Record<string, unknown>[]) {
      if (!isUuid(d?.id)) return "Lỗi có id không hợp lệ.";
      const severity = SEVERITIES.has(d.severity as string) ? (d.severity as QcSeverity) : null;
      defects.push({
        id: d.id,
        defectTypeId: isUuid(d.defectTypeId) ? d.defectTypeId : null,
        code: optStr(d.code, 20),
        nameVi: optStr(d.nameVi, 200),
        nameEn: optStr(d.nameEn, 200),
        severity,
        qty: Math.max(1, optInt(d.qty) ?? 1),
        noteVi: optStr(d.noteVi, 1000),
      });
    }
    items.push({
      id: raw.id,
      seq,
      itemNo: str(raw.itemNo, 100) || "?",
      description: optStr(raw.description, 500),
      lotQty: optInt(raw.lotQty),
      supplierName: str(raw.supplierName, 200),
      cartonSize: optStr(raw.cartonSize, 100),
      sampleCartons: optInt(raw.sampleCartons),
      noteVi: optStr(raw.noteVi, 2000),
      defects,
      spec: keyedNums(raw.spec),
      measures: keyedNums(raw.measures),
      checks: keyedChecks(raw.checks),
    });
  }

  return {
    code,
    status: b.status === "DONE" ? ("DONE" as const) : ("DRAFT" as const),
    customerCode: str(b.customerCode, 60).toUpperCase(),
    sales: str(b.sales, 100),
    orderNo: optStr(b.orderNo, 100),
    piNo: optStr(b.piNo, 100),
    inspectionDate: new Date(`${date}T00:00:00Z`),
    inspectorIds: Array.isArray(b.inspectorIds) ? (b.inspectorIds as unknown[]).filter(isUuid) : [],
    totalQty: optInt(b.totalQty),
    // Cột % đóng gói chỉ chứa tối đa 999.99 — giữ trong 0..100.
    packedPct: (() => {
      const p = optNum(b.packedPct);
      return p == null ? null : Math.min(100, Math.max(0, Math.round(p * 100) / 100));
    })(),
    resultOverride: RESULTS.has(b.resultOverride as string) ? (b.resultOverride as QcResult) : null,
    aql: parseAql(b.aql) ?? COMPANY_AQL,
    remarksVi: optStr(b.remarksVi, 5000),
    items,
  };
}

// Lưu cả phiếu một lần (ghi đè mã hàng và lỗi theo bản trên điện thoại).
// Gọi lại nhiều lần với cùng dữ liệu không sinh bản trùng.
async function handlePUT(request: Request, { params }: Ctx) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Sai mã phiếu." }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Dữ liệu trống." }, { status: 400 });
  const data = parseBody(id, body);
  if (typeof data === "string") return NextResponse.json({ error: data }, { status: 400 });

  const existing = await loadEditableInspection(me, id);
  if (existing === "forbidden") return NextResponse.json({ error: "Không có quyền sửa phiếu này." }, { status: 403 });

  // Danh mục: khách hàng theo mã, NCC theo tên — gõ mới thì tự thêm.
  let customerId: string | null = null;
  if (data.customerCode) {
    const c = await prisma.qcCustomer.upsert({
      where: { code: data.customerCode },
      create: { code: data.customerCode, name: data.customerCode, sales: data.sales || null, isNew: !canManageCatalog(me.role) },
      update: data.sales ? { sales: data.sales } : {},
    });
    customerId = c.id;
  }
  const supplierIds = new Map<string, string>();
  for (const name of new Set(data.items.map((i) => i.supplierName).filter(Boolean))) {
    const found =
      (await prisma.qcSupplier.findFirst({ where: { name: { equals: name, mode: "insensitive" } } })) ??
      (await prisma.qcSupplier.create({ data: { name, isNew: !canManageCatalog(me.role) } }));
    supplierIds.set(name, found.id);
  }

  const resultAuto = autoResult(data.items, data.aql);
  const removedKeys: string[] = [];

  try {
    await prisma.$transaction(
      async (tx) => {
        const common = {
          code: data.code,
          status: data.status,
          customerId,
          orderNo: data.orderNo,
          piNo: data.piNo,
          inspectionDate: data.inspectionDate,
          inspectorIds: data.inspectorIds,
          totalQty: data.totalQty,
          packedPct: data.packedPct,
          resultAuto,
          resultOverride: data.resultOverride,
          aqlLevel: data.aql.level,
          aqlCr: data.aql.cr,
          aqlMa: data.aql.ma,
          aqlMi: data.aql.mi,
          remarksVi: data.remarksVi,
        };
        const prev = await tx.qcInspection.findUnique({ where: { id }, select: { completedAt: true } });
        const completedAt = data.status === "DONE" ? (prev?.completedAt ?? new Date()) : null;
        await tx.qcInspection.upsert({
          where: { id },
          create: { id, type: "FINAL", createdById: me.id, ...common, completedAt },
          update: { ...common, completedAt },
        });

        // Mã hàng / lỗi đã bị xoá trên điện thoại → xoá ở đây (ảnh của chúng
        // tự xoá theo; file trên R2 xoá sau khi lưu xong).
        const keepItems = data.items.map((i) => i.id);
        const keepDefects = data.items.flatMap((i) => i.defects.map((d) => d.id));
        const gone = await tx.qcPhoto.findMany({
          where: {
            inspectionId: id,
            OR: [
              // "not: null" để danh sách rỗng không kéo theo ảnh không thuộc lỗi nào.
              { itemId: { not: null, notIn: keepItems } },
              { defectId: { not: null, notIn: keepDefects } },
            ],
          },
          select: { r2Key: true },
        });
        removedKeys.push(...gone.map((p) => p.r2Key));
        await tx.qcInspectionItem.deleteMany({ where: { inspectionId: id, id: { notIn: keepItems } } });
        // Tạm dời seq để không đụng ràng buộc (inspectionId, seq) khi đổi thứ tự.
        await tx.qcInspectionItem.updateMany({ where: { inspectionId: id }, data: { seq: { increment: 10000 } } });

        for (const it of data.items) {
          const a = evalItem(it, data.aql);
          const row = {
            seq: it.seq,
            itemNo: it.itemNo,
            description: it.description,
            lotQty: it.lotQty,
            supplierId: it.supplierName ? (supplierIds.get(it.supplierName) ?? null) : null,
            cartonSize: it.cartonSize,
            sampleCartons: it.sampleCartons,
            noteVi: it.noteVi,
            sampleSize: a.sample,
            allowCr: a.allow.CR,
            allowMa: a.allow.MA,
            allowMi: a.allow.MI,
            foundCr: a.found.CR,
            foundMa: a.found.MA,
            foundMi: a.found.MI,
            result: itemResult(it, data.aql),
            checklist: { spec: it.spec, measures: it.measures, checks: it.checks },
          };
          await tx.qcInspectionItem.upsert({
            where: { id: it.id },
            create: { id: it.id, inspectionId: id, ...row },
            update: row,
          });
          await tx.qcItemDefect.deleteMany({ where: { itemId: it.id, id: { notIn: it.defects.map((d) => d.id) } } });
          for (const d of it.defects) {
            const { id: defectId, ...rest } = d;
            await tx.qcItemDefect.upsert({
              where: { id: defectId },
              create: { id: defectId, itemId: it.id, ...rest },
              update: rest,
            });
          }
        }
      },
      { timeout: 30000, maxWait: 10000 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: "Mã phiếu bị trùng." }, { status: 409 });
    }
    throw e;
  }

  await Promise.allSettled(removedKeys.map((k) => deleteFile(k)));
  const saved = await prisma.qcInspection.findUnique({ where: { id }, select: { updatedAt: true } });
  return NextResponse.json({ ok: true, resultAuto, updatedAt: saved?.updatedAt.toISOString() });
}

// Xoá phiếu cùng toàn bộ ảnh và báo cáo trên R2.
async function handleDELETE(_request: Request, { params }: Ctx) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Sai mã phiếu." }, { status: 400 });

  const existing = await loadEditableInspection(me, id);
  if (existing === "missing") return NextResponse.json({ ok: true });
  if (existing === "forbidden") return NextResponse.json({ error: "Không có quyền xoá phiếu này." }, { status: 403 });

  const [photos, reports] = await Promise.all([
    prisma.qcPhoto.findMany({ where: { inspectionId: id }, select: { r2Key: true } }),
    prisma.qcReport.findMany({ where: { inspectionId: id }, select: { r2Key: true } }),
  ]);
  await prisma.qcInspection.delete({ where: { id } });
  await Promise.allSettled([...photos, ...reports].map((f) => deleteFile(f.r2Key)));
  return NextResponse.json({ ok: true });
}

export const GET = withErrors("GET inspections/[id]", handleGET);
export const PUT = withErrors("PUT inspections/[id]", handlePUT);
export const DELETE = withErrors("DELETE inspections/[id]", handleDELETE);
