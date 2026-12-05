import { Router, type Request, type Response } from 'express';
import PDFDocument from 'pdfkit';
import { getScanById } from '../services/scanner.js';

const router = Router();

router.get('/report/:scanId', async (req: Request, res: Response) => {
  const scanId = String(req.params['scanId'] || '');
  const scan = await getScanById(scanId);
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }

  const safeFile = scan.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40) || 'report';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="AccessLayer-WCAG-Report-${safeFile}.pdf"`,
  );

  const doc = new PDFDocument({ margin: 48, size: 'A4' });
  doc.pipe(res);

  // Cover Header Banner
  doc.rect(0, 0, doc.page.width, 110).fill('#0f2d5c');
  doc
    .fillColor('#ffffff')
    .fontSize(22)
    .font('Helvetica-Bold')
    .text('AccessLayer Compliance Report', 48, 32);
  doc
    .fontSize(11)
    .font('Helvetica')
    .fillColor('#cbd5e1')
    .text('WCAG 2.2 Level AA Automated Audit & Remediation Guide', 48, 62);

  doc.moveDown(3.2);
  doc.fillColor('#0f172a');

  // Target Metadata
  doc.fontSize(14).font('Helvetica-Bold').text(scan.title || 'Audited Web Application');
  doc
    .fontSize(10)
    .font('Helvetica')
    .fillColor('#334155')
    .text(`URL: ${scan.url}`)
    .text(`Scan ID: ${scan.scanId}`)
    .text(`Generated: ${new Date(scan.createdAt).toUTCString()}`);

  doc.moveDown(1.2);

  // Score Summary Box
  const boxY = doc.y;
  doc.roundedRect(48, boxY, doc.page.width - 96, 82, 8).fillAndStroke('#f8fafc', '#cbd5e1');
  doc
    .fillColor('#0f172a')
    .fontSize(11)
    .font('Helvetica-Bold')
    .text('BASELINE ACCESSIBILITY SCORE', 66, boxY + 14);
  doc
    .fillColor('#be123c')
    .fontSize(28)
    .text(`${scan.score} / 100`, 66, boxY + 32);

  doc
    .fillColor('#0f172a')
    .fontSize(11)
    .font('Helvetica-Bold')
    .text('PROJECTED SCORE AFTER PATCHES', 310, boxY + 14);
  doc
    .fillColor('#047857')
    .fontSize(28)
    .text(`${scan.projectedScore} / 100`, 310, boxY + 32);

  doc.y = boxY + 98;
  doc.fillColor('#0f172a');

  // Executive Summary
  doc.fontSize(13).font('Helvetica-Bold').text('1. Executive Summary');
  doc.moveDown(0.3);
  doc
    .fontSize(10)
    .font('Helvetica')
    .fillColor('#1e293b')
    .text(
      `AccessLayer scanned ${scan.url} using Playwright and axe-core. The baseline audit identified ${scan.summary.totalIssues} failing rule categories across ${scan.summary.totalAffectedNodes} DOM elements (${scan.summary.byImpact.critical} critical, ${scan.summary.byImpact.serious} serious, ${scan.summary.byImpact.moderate} moderate, ${scan.summary.byImpact.minor} minor). Applying the generated code patches raises the verified score from ${scan.score} to ${scan.projectedScore}.`,
      { align: 'left', lineGap: 3 },
    );

  doc.moveDown(0.8);

  // Regulatory Context (India RPwD Act 2016)
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#0f172a').text('2. Regulatory Context (India RPwD Act 2016)');
  doc.moveDown(0.3);
  doc
    .fontSize(9.5)
    .font('Helvetica')
    .fillColor('#334155')
    .text(
      'Under India\'s Rights of Persons with Disabilities (RPwD) Act, 2016 (Section 42 and Rule 15 of the RPwD Rules, 2017), public digital services, banking portals, and customer-facing websites are expected to conform to recognized accessibility standards such as WCAG 2.1/2.2 AA and GIGW. Note: This automated report is provided for technical remediation context only and does not constitute formal legal advice or certification; manual assistive-technology testing is recommended.',
      { lineGap: 2.5 },
    );

  doc.moveDown(1);

  // WCAG Conformance Summary Table
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#0f172a').text('3. WCAG 2.2 AA Conformance Summary');
  doc.moveDown(0.4);

  const tableLeft = 48;
  const colWidths = [150, 120, 75, 70, 84];
  const headers = ['Rule / Issue', 'WCAG Criterion', 'Severity', 'Nodes', 'Status'];

  const drawRow = (cells: string[], isHeader = false) => {
    if (doc.y > doc.page.height - 90) doc.addPage();
    const y = doc.y;
    if (isHeader) {
      doc.rect(tableLeft, y - 3, 499, 20).fill('#e2e8f0');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
    } else {
      doc.fillColor('#1e293b').font('Helvetica').fontSize(8.5);
    }
    let x = tableLeft + 4;
    cells.forEach((cell, idx) => {
      doc.text(cell, x, y + 2, { width: (colWidths[idx] || 80) - 6, ellipsis: true, lineBreak: false });
      x += colWidths[idx] || 80;
    });
    doc.y = y + 20;
  };

  drawRow(headers, true);
  for (const issue of scan.issues) {
    drawRow([
      issue.ruleId,
      `${issue.wcagCriterion} (${issue.wcagLevel})`,
      issue.impact.toUpperCase(),
      String(issue.nodeCount),
      'Fail (Patch Ready)',
    ]);
  }

  doc.moveDown(1.2);

  // Ranked Issues & Patches
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#0f172a').text('4. Ranked Issues & Recommended Code Patches');
  doc.moveDown(0.5);

  scan.issues.forEach((issue, idx) => {
    if (doc.y > doc.page.height - 150) {
      doc.addPage();
    }
    doc
      .fontSize(11)
      .font('Helvetica-Bold')
      .fillColor('#0f2d5c')
      .text(`${idx + 1}. ${issue.title} [${issue.impact.toUpperCase()}]`);
    doc
      .fontSize(9)
      .font('Helvetica')
      .fillColor('#475569')
      .text(
        `WCAG ${issue.wcagCriterion} (${issue.wcagLevel}) • Affected groups: ${issue.affectedGroups.join(', ')} • ${issue.nodeCount} element(s)`,
      );
    doc.moveDown(0.2);
    doc.fontSize(9.5).fillColor('#1e293b').text(issue.plainExplanation, { lineGap: 2 });

    const firstPatch = issue.patches[0];
    if (firstPatch) {
      doc.moveDown(0.25);
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0f172a').text(`Suggested Fix (${firstPatch.selector}):`);
      doc
        .font('Courier')
        .fontSize(8)
        .fillColor('#be123c')
        .text(`- ${firstPatch.beforeHtml.slice(0, 180)}`);
      doc
        .font('Courier')
        .fontSize(8)
        .fillColor('#047857')
        .text(`+ ${firstPatch.afterHtml.slice(0, 180)}`);
    }
    doc.moveDown(0.75);
  });

  doc.end();
});

export default router;
