import XLSX from 'xlsx';
import fs from 'fs/promises';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');

/**
 * Parse spreadsheet files (XLSX, CSV)
 * @param {string} filePath - Path to the spreadsheet file
 * @returns {Promise<Object>} Parsed data structure
 */
export async function parseSpreadsheet(filePath) {
  try {
    const workbook = XLSX.readFile(filePath);
    const sheetNames = workbook.SheetNames;
    const data = {};

    // Parse each sheet
    for (const sheetName of sheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
        header: 1,
        defval: null 
      });
      data[sheetName] = jsonData;
    }

    return {
      type: 'spreadsheet',
      sheets: data,
      sheetNames
    };
  } catch (error) {
    throw new Error(`Failed to parse spreadsheet: ${error.message}`);
  }
}

/**
 * Prepare image file for processing (read as base64)
 * @param {string} filePath - Path to the image file
 * @returns {Promise<Object>} Image data ready for Vision API
 */
export async function prepareImage(filePath) {
  try {
    const imageBuffer = await fs.readFile(filePath);
    const base64Image = imageBuffer.toString('base64');
    const ext = path.extname(filePath).toLowerCase();
    
    // Determine MIME type
    const mimeTypes = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp'
    };
    
    const mimeType = mimeTypes[ext] || 'image/png';

    return {
      type: 'image',
      base64: base64Image,
      mimeType,
      buffer: imageBuffer
    };
  } catch (error) {
    throw new Error(`Failed to prepare image: ${error.message}`);
  }
}

/**
 * Parse PDF file and extract text
 * @param {string} filePath - Path to the PDF file
 * @returns {Promise<Object>} Parsed PDF data
 */
export async function parsePDF(filePath) {
  try {
    console.log('Parsing PDF file:', filePath);
    const dataBuffer = await fs.readFile(filePath);
    console.log('PDF file read, size:', dataBuffer.length, 'bytes');
    
    // pdf-parse v2+ uses PDFParse class
    const pdfParser = new PDFParse({ data: dataBuffer });
    const pdfData = await pdfParser.getText();
    
    console.log('PDF parsed successfully:', {
      hasText: !!pdfData.text,
      textLength: pdfData.text?.length || 0,
      numPages: pdfData.total || pdfData.numpages || 'unknown',
      keys: Object.keys(pdfData || {})
    });
    
    return {
      type: 'pdf',
      text: pdfData.text || '',
      numPages: pdfData.total || pdfData.numpages || 1,
      info: pdfData.info || null
    };
  } catch (error) {
    console.error('PDF parsing error:', error);
    console.error('Error stack:', error.stack);
    throw new Error(`Failed to parse PDF: ${error.message}`);
  }
}

/**
 * Detect file type and parse accordingly
 * @param {string} filePath - Path to the file
 * @param {string} mimeType - MIME type of the file
 * @returns {Promise<Object>} Parsed file data
 */
export async function parseFile(filePath, mimeType) {
  const ext = path.extname(filePath).toLowerCase();
  
  // Spreadsheet formats
  if (['.xlsx', '.xls', '.csv'].includes(ext) || 
      mimeType?.includes('spreadsheet') || 
      mimeType?.includes('excel') ||
      mimeType?.includes('csv')) {
    return await parseSpreadsheet(filePath);
  }
  
  // PDF formats
  if (ext === '.pdf' || mimeType === 'application/pdf') {
    return await parsePDF(filePath);
  }
  
  // Image formats
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext) ||
      mimeType?.startsWith('image/')) {
    return await prepareImage(filePath);
  }
  
  throw new Error(`Unsupported file type: ${ext || mimeType}`);
}

