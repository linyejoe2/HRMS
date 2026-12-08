import { Router } from 'express';
import { authenticateCronToken } from '../middleware/cronAuth';
import { cronController } from '../controllers/cronController';

// Scheduled jobs, triggered only by the ofelia scheduler container (ofelia.ini).
const router = Router();

router.use(authenticateCronToken);

router.post('/attendance/scan', cronController.scanAttendanceFiles);
router.post('/attendance/create', cronController.createAttendance);
router.post('/officialbusiness/auto-approve', cronController.autoApproveOfficialBusiness);

export default router;
