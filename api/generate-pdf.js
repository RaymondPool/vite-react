import { validateRoiInput, calculateRoi } from '../lib/roi.js';
import { generateROIPDF } from '../lib/pdf.js';

// Figures are recomputed from the inputs, never taken from the client.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const parsed = validateRoiInput(req.body);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });

  try {
    const pdfBuffer = await generateROIPDF({ ...parsed.values, ...calculateRoi(parsed.values) });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="ROI_Report.pdf"');
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Error generating PDF:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
