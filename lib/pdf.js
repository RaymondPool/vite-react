import PDFDocument from 'pdfkit';

const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function generateROIPDF(data) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(24).font('Helvetica-Bold').text('Bayou Bros', { align: 'center' });
    doc.fontSize(12).font('Helvetica').text('ROI Calculation Report', { align: 'center' });
    doc.moveDown();
    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke().moveDown();
    doc.fontSize(10).text(`Generated: ${new Date().toLocaleDateString('en-US')}`, { align: 'right' });
    doc.moveDown();

    doc.fontSize(14).font('Helvetica-Bold').text('Your Information', { underline: true });
    doc.fontSize(12).font('Helvetica').text(`Email: ${data.email}`);
    doc.text(`Task: ${data.taskName}`);
    doc.text(`Industry: ${data.industry}`);
    doc.text(`Employees: ${data.employees}`);
    doc.text(`Hours per Week: ${data.hoursPerWeek}`);
    doc.text(`Hourly Rate: ${money(data.hourlyRate)}`);
    doc.moveDown();

    doc.fontSize(14).font('Helvetica-Bold').text('Your Financial Loss', { underline: true });
    doc.fontSize(12).font('Helvetica');
    doc.text(`Weekly Loss: ${money(data.weeklyLoss)}`);
    doc.text(`Monthly Loss: ${money(data.monthlyLoss)}`);
    doc.text(`Yearly Loss: ${money(data.yearlyLoss)}`);
    doc.moveDown();

    doc.fontSize(14).font('Helvetica-Bold').text('Next Steps', { underline: true });
    doc.fontSize(12).font('Helvetica');
    doc.text('1. Review this report to understand your operational costs');
    doc.text('2. Reach out to our team to discuss AI automation solutions');
    doc.text('3. Get a custom implementation plan tailored to your business');
    doc.moveDown();

    doc.fontSize(10).text('Bayou Bros | bayoubiz.systeme.io', { align: 'center' });
    doc.end();
  });
}
