import { Router } from 'express';
import { attendanceController } from '../controllers';
import { authenticateToken, requireRole } from '../middleware';

const router = Router();

// Scheduled attendance jobs (file scan, empty-record creation) live under /api/cron.

// All routes require authentication
router.use(authenticateToken);

// HR/Admin only routes
router.get('/clean-holidays', requireRole(['admin']), attendanceController.cleanHolidayRecords);
router.post('/import/:date', requireRole(['admin', 'hr']), attendanceController.importByDate);
router.post('/scan', requireRole(['admin', 'hr']), attendanceController.scanAndImport);
router.post('/scan/now', requireRole(['admin', 'hr']), attendanceController.runScanNow);
router.get('/files', requireRole(['admin', 'hr']), attendanceController.getTrackedFiles);
router.get('/files/stats', requireRole(['admin', 'hr']), attendanceController.getFileStats);
router.get('/employee/:empID', requireRole(['admin', 'hr', 'manager']), attendanceController.getEmployeeAttendance);
router.post('/employee/:empID/recreate', requireRole(['admin', 'hr']), attendanceController.recreateEmployeeAttendance);

// All authenticated users can access these
router.get('/date/:date', attendanceController.getByDate);
router.get('/daterange', attendanceController.getByDateRange);
router.get('/my', attendanceController.getMyAttendance);

export default router;