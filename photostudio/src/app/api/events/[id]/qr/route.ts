import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import QRCode from "qrcode";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";
import { generateOpaqueToken } from "@/lib/security";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id, title, event_date, studio_name, qr_token, slug")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const env = getServerEnv();
  const baseUrl = env.publicEventBaseUrl.replace(/\/$/, "");
  const qrUrl = `${baseUrl}/q/${event.qr_token}`;
  const format = new URL(request.url).searchParams.get("format") ?? "png";

  const rawQrBuffer = await QRCode.toBuffer(qrUrl, {
    type: "png",
    width: 1024,
    margin: 2,
    errorCorrectionLevel: "H",
    color: { dark: "#161614", light: "#FFFFFF" },
  });

  const logoPath = path.resolve(process.cwd(), "public/logo.png");
  const logoBytes = fs.existsSync(logoPath) ? fs.readFileSync(logoPath) : null;

  let pngBuffer = rawQrBuffer;
  if (logoBytes) {
    try {
      const badgeSize = 248;
      const logoSize = 200;

      const badgeSvg = Buffer.from(
        `<svg width="${badgeSize}" height="${badgeSize}" xmlns="http://www.w3.org/2000/svg">
          <rect x="2" y="2" width="${badgeSize - 4}" height="${badgeSize - 4}" rx="40" fill="#FFFFFF" stroke="#E6E1D4" stroke-width="2"/>
        </svg>`,
      );

      const logoMask = Buffer.from(
        `<svg width="${logoSize}" height="${logoSize}" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="0" width="${logoSize}" height="${logoSize}" rx="28" fill="#FFFFFF"/>
        </svg>`,
      );

      const roundedLogo = await sharp(logoBytes)
        .resize(logoSize, logoSize, { fit: "cover" })
        .composite([{ input: logoMask, blend: "dest-in" }])
        .png()
        .toBuffer();

      const badgeOffset = Math.round((badgeSize - logoSize) / 2);
      const badgeWithLogo = await sharp(badgeSvg)
        .composite([{ input: roundedLogo, top: badgeOffset, left: badgeOffset }])
        .png()
        .toBuffer();

      const qrOffset = Math.round((1024 - badgeSize) / 2);
      pngBuffer = await sharp(rawQrBuffer)
        .composite([{ input: badgeWithLogo, top: qrOffset, left: qrOffset }])
        .png()
        .toBuffer();
    } catch {
      pngBuffer = rawQrBuffer;
    }
  }

  if (format === "pdf") {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const qrImage = await pdfDoc.embedPng(pngBuffer);
    const qrSize = 320;
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 36,
      y: 36,
      width: width - 72,
      height: height - 72,
      borderColor: rgb(0.9, 0.88, 0.85),
      borderWidth: 1.5,
      color: rgb(1, 1, 1),
    });

    if (logoBytes) {
      const logoImage = await pdfDoc.embedPng(logoBytes);
      page.drawImage(logoImage, {
        x: width - 64 - 44,
        y: height - 122,
        width: 44,
        height: 44,
      });
    }

    page.drawText((event.studio_name || "Everframe").toUpperCase().slice(0, 48), {
      x: 64,
      y: height - 108,
      size: 11,
      font: fontBold,
      color: rgb(0.36, 0.35, 0.33),
    });

    page.drawText(event.title.slice(0, 48), {
      x: 64,
      y: height - 150,
      size: 28,
      font: fontBold,
      color: rgb(0.08, 0.08, 0.08),
    });

    page.drawText(`Event date: ${event.event_date}`, {
      x: 64,
      y: height - 180,
      size: 13,
      font: fontReg,
      color: rgb(0.36, 0.35, 0.33),
    });

    page.drawImage(qrImage, {
      x: (width - qrSize) / 2,
      y: height / 2 - qrSize / 2 + 10,
      width: qrSize,
      height: qrSize,
    });

    const cta = "Scan to view & find your photos";
    const ctaWidth = fontBold.widthOfTextAtSize(cta, 18);
    page.drawText(cta, {
      x: (width - ctaWidth) / 2,
      y: 170,
      size: 18,
      font: fontBold,
      color: rgb(0.08, 0.08, 0.08),
    });

    const urlWidth = fontReg.widthOfTextAtSize(qrUrl, 10.5);
    page.drawText(qrUrl, {
      x: (width - urlWidth) / 2,
      y: 138,
      size: 10.5,
      font: fontReg,
      color: rgb(0.36, 0.35, 0.33),
    });

    const pdfBytes = await pdfDoc.save();
    return new NextResponse(new Uint8Array(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="everframe-qr-${event.slug}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return new NextResponse(new Uint8Array(pngBuffer), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="everframe-qr-${event.slug}.png"`,
      "Cache-Control": "no-store",
    },
  });
}

// Rotate QR token & revoke previous link/sessions
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const service = createServiceSupabase();
  const { data: existing } = await service
    .from("events")
    .select("id, access_version")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const newQrToken = generateOpaqueToken(10);
  const { data: updated, error } = await service
    .from("events")
    .update({
      qr_token: newQrToken,
      access_version: existing.access_version + 1,
    })
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .select("id, qr_token, slug, access_version")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "Failed to rotate QR" }, { status: 500 });
  }

  return NextResponse.json({ event: updated });
}
