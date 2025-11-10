import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { extractScheduleData } from '../agent.js';
import { readGeneratedJSON, generateAllOutputs } from '../tools/jsonGenerator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// In-memory storage for extracted data awaiting confirmation
// In production, consider using Redis or a database
// Structure: { extractedData, confirmedShiftPatterns, confirmedEmployees, confirmedSchedule, step }
const pendingExtractions = new Map();

// Configure multer for file uploads
const upload = multer({
  dest: path.join(__dirname, '../../uploads/'),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/gif',
      'image/webp',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'application/vnd.ms-excel', // .xls
      'text/csv',
      'application/csv',
      'application/pdf' // PDF files
    ];

    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Please upload a spreadsheet, PDF, or image file.'));
    }
  }
});

/**
 * POST /api/upload
 * Upload, extract schedule data, and generate JSON files directly
 */
router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const filePath = req.file.path;
  const mimeType = req.file.mimetype;

  try {
      // Extract data from file
      const result = await extractScheduleData(filePath, mimeType);
      
      console.log('Extraction result:', {
        success: result.success,
        hasExtractedData: !!result.extractedData,
        weeksCount: result.extractedData?.weeks?.length || 0,
        employeesCount: result.extractedData?.employees?.length || 0,
        scheduleCount: result.extractedData?.schedule?.length || 0
      });
      
      // Validate extraction
      if (!result.success || !result.extractedData) {
        console.error('Extraction failed:', result);
        return res.status(500).json({
          success: false,
          error: 'Failed to extract data from file. Please check the file format and try again.'
        });
      }

      // Ensure extractedData has the correct structure
      const extractedData = {
        weeks: Array.isArray(result.extractedData.weeks) ? result.extractedData.weeks : [],
        employees: Array.isArray(result.extractedData.employees) ? result.extractedData.employees : [],
        schedule: Array.isArray(result.extractedData.schedule) ? result.extractedData.schedule : []
      };

      // Generate JSON files directly
      const outputPaths = await generateAllOutputs(extractedData);
      
      // Read the generated JSON files
      const outputs = {
        shiftPatternTemplate: await readGeneratedJSON(outputPaths.shiftPatternTemplate),
        employees: await readGeneratedJSON(outputPaths.employees),
        soonSchedule: await readGeneratedJSON(outputPaths.soonSchedule)
      };

      // Extract just the folder name for display
      const folderName = path.basename(outputPaths.outputDir);
      
      res.json({
        success: true,
        message: 'Schedule extracted and JSON files generated successfully.',
        outputs,
        outputDir: outputPaths.outputDir,
        folderName: folderName, // Add folder name for easier frontend display
        filePaths: {
          shiftPatternTemplate: outputPaths.shiftPatternTemplate,
          employees: outputPaths.employees,
          soonSchedule: outputPaths.soonSchedule
        }
      });
    } catch (error) {
      // Clean up uploaded file on error
      if (req.file?.path) {
        try {
          await fs.unlink(req.file.path);
        } catch (cleanupError) {
          console.warn('Failed to cleanup uploaded file on error:', cleanupError);
        }
      }

      console.error('Upload error:', error);
      console.error('Error stack:', error.stack);
      console.error('Error details:', {
        message: error.message,
        name: error.name,
        code: error.code
      });
      
      // Ensure we always send a response
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: error.message || 'Failed to process schedule file',
          errorType: error.name || 'UnknownError'
        });
      } else {
        console.error('Response already sent, cannot send error response');
      }
    } finally {
      // Clean up uploaded file after processing (if not already cleaned up)
      if (req.file?.path) {
        try {
          await fs.unlink(req.file.path);
        } catch (cleanupError) {
          // File might already be deleted, ignore
        }
      }
    }
});

/**
 * POST /api/confirm-shift-patterns
 * Confirm or edit shift patterns (Step 1)
 */
router.post('/confirm-shift-patterns', express.json(), async (req, res) => {
  try {
    const { sessionId, shiftPatterns, feedback } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    const pendingData = pendingExtractions.get(sessionId);
    if (!pendingData) {
      return res.status(404).json({ error: 'Session not found or expired' });
    }

    // Process feedback if provided (agent-based refinement)
    let finalShiftPatterns = shiftPatterns || pendingData.extractedData.weeks;
    
    if (feedback && feedback.trim()) {
      const { refineExtraction } = await import('../agent.js');
      const refined = await refineExtraction(
        pendingData.extractedData,
        { type: 'shiftPatterns', feedback, currentData: finalShiftPatterns }
      );
      if (refined && refined.weeks) {
        finalShiftPatterns = refined.weeks;
      }
    }

    // Update session with confirmed shift patterns
    pendingData.confirmedShiftPatterns = finalShiftPatterns;
    pendingData.step = 2; // Move to next step

    res.json({
      success: true,
      message: 'Shift patterns confirmed. Proceeding to employee confirmation.',
      step: 2,
      shiftPatterns: finalShiftPatterns
    });
  } catch (error) {
    console.error('Shift patterns confirmation error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to confirm shift patterns'
    });
  }
});

/**
 * POST /api/confirm-employees
 * Confirm or edit employees (Step 2)
 */
router.post('/confirm-employees', express.json(), async (req, res) => {
  try {
    const { sessionId, employees, feedback } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    const pendingData = pendingExtractions.get(sessionId);
    if (!pendingData) {
      return res.status(404).json({ error: 'Session not found or expired' });
    }

    // Process feedback if provided
    let finalEmployees = employees || pendingData.extractedData.employees || [];
    
    if (feedback && feedback.trim()) {
      const { refineExtraction } = await import('../agent.js');
      const refined = await refineExtraction(
        pendingData.extractedData,
        { type: 'employees', feedback, currentData: finalEmployees }
      );
      if (refined && refined.employees) {
        finalEmployees = refined.employees;
      }
    }

    // Update session with confirmed employees
    pendingData.confirmedEmployees = finalEmployees;
    pendingData.step = 3; // Move to next step

    res.json({
      success: true,
      message: 'Employees confirmed. Proceeding to schedule confirmation.',
      step: 3,
      employees: finalEmployees
    });
  } catch (error) {
    console.error('Employees confirmation error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to confirm employees'
    });
  }
});

/**
 * POST /api/confirm-schedule
 * Confirm or edit schedule instances (Step 3)
 */
router.post('/confirm-schedule', express.json(), async (req, res) => {
  try {
    const { sessionId, schedule, feedback } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    const pendingData = pendingExtractions.get(sessionId);
    if (!pendingData) {
      return res.status(404).json({ error: 'Session not found or expired' });
    }

    // Process feedback if provided
    let finalSchedule = schedule || pendingData.extractedData.schedule || [];
    
    if (feedback && feedback.trim()) {
      const { refineExtraction } = await import('../agent.js');
      const refined = await refineExtraction(
        pendingData.extractedData,
        { type: 'schedule', feedback, currentData: finalSchedule }
      );
      if (refined && refined.schedule) {
        finalSchedule = refined.schedule;
      }
    }

    // Update session with confirmed schedule
    pendingData.confirmedSchedule = finalSchedule;
    pendingData.step = 4; // Ready for finalization

    res.json({
      success: true,
      message: 'Schedule confirmed. Ready to generate final JSON files.',
      step: 4,
      schedule: finalSchedule
    });
  } catch (error) {
    console.error('Schedule confirmation error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to confirm schedule'
    });
  }
});

/**
 * POST /api/finalize
 * Generate final JSON outputs after all steps are confirmed
 */
router.post('/finalize', express.json(), async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    const pendingData = pendingExtractions.get(sessionId);
    if (!pendingData) {
      return res.status(404).json({ error: 'Session not found or expired' });
    }

    // Check if all steps are confirmed
    if (!pendingData.confirmedShiftPatterns || !pendingData.confirmedEmployees || !pendingData.confirmedSchedule) {
      return res.status(400).json({ error: 'All steps must be confirmed before finalization' });
    }

    // Prepare final data structure
    const finalData = {
      weeks: pendingData.confirmedShiftPatterns,
      employees: pendingData.confirmedEmployees,
      schedule: pendingData.confirmedSchedule
    };

    // Generate JSON outputs in session-specific folder
    const outputPaths = await generateAllOutputs(finalData, sessionId);
    
    // Read the generated JSON files
    const outputs = {
      shiftPatternTemplate: await readGeneratedJSON(outputPaths.shiftPatternTemplate),
      employees: await readGeneratedJSON(outputPaths.employees),
      soonSchedule: await readGeneratedJSON(outputPaths.soonSchedule)
    };

    // Clean up pending data
    pendingExtractions.delete(sessionId);

    res.json({
      success: true,
      message: 'JSON files generated successfully',
      outputs,
      outputDir: outputPaths.outputDir
    });
  } catch (error) {
    console.error('Finalization error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate final outputs'
    });
  }
});

/**
 * POST /api/reject
 * Reject extracted data and clear session
 */
router.post('/reject', express.json(), async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (sessionId && pendingExtractions.has(sessionId)) {
      pendingExtractions.delete(sessionId);
    }

    res.json({
      success: true,
      message: 'Extraction rejected. You can upload a new file.'
    });
  } catch (error) {
    console.error('Rejection error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to reject extraction'
    });
  }
});

/**
 * GET /api/test-extraction
 * Test endpoint to verify extraction service is working
 */
router.get('/test-extraction', async (req, res) => {
  try {
    res.json({
      success: true,
      message: 'Extraction service is running',
      pendingSessions: pendingExtractions.size,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/chat
 * Chat endpoint for interactive conversation
 */
router.post('/chat', express.json(), async (req, res) => {
  try {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required' });
    }

    const { chatWithAgent } = await import('../agent.js');
    const response = await chatWithAgent(messages);

    res.json({
      success: true,
      message: response
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to process chat message'
    });
  }
});

/**
 * GET /api/download/:type
 * Download generated JSON files
 * type: 'shift-pattern', 'employees', or 'soon-schedule'
 */
router.get('/download/:type', async (req, res) => {
  try {
    const { type } = req.params;
    const outputDir = path.join(__dirname, '../../output');
    
    const fileMap = {
      'shift-pattern': 'shift-pattern-template.json',
      'employees': 'employees.json',
      'soon-schedule': 'soon-schedule.json'
    };

    const fileName = fileMap[type];
    if (!fileName) {
      return res.status(400).json({ error: 'Invalid download type' });
    }

    const filePath = path.join(outputDir, fileName);
    const data = await readGeneratedJSON(filePath);

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.json(data);
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to download file'
    });
  }
});

export default router;

