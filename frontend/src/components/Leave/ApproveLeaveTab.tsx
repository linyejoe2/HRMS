import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Tabs,
  Tab,
  Badge
} from '@mui/material';
import { useSearchParams, useNavigate } from 'react-router-dom';
import ApproveLeaveList from './ApproveLeaveList';
import ApprovePostClockList from '../PostClock/ApprovePostClockList';
import ApproveBusinessTripList from '../BusinessTrip/ApproveBusinessTripList';
import ApproveOfficialBusinessTab from '../OfficialBusiness/ApproveOfficialBusinessTab';
import SystemApprovedOfficialBusinessList from '../OfficialBusiness/SystemApprovedOfficialBusinessList';
import ApproveSubstituteList from './ApproveSubstituteList';
import ApproveManagerList from './ApproveManagerList';
import ApprovePostClockWitnessList from '../PostClock/ApprovePostClockWitnessList';
import { useAuth } from '../../contexts/AuthContext';
import { UserLevel } from '../../types';
import { usePendingApprovalCounts } from '../../hooks/usePendingApprovalCounts';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`approval-tabpanel-${index}`}
      aria-labelledby={`approval-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ pt: 3 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

function a11yProps(index: number) {
  return {
    id: `approval-tab-${index}`,
    'aria-controls': `approval-tabpanel-${index}`,
  };
}

const TAB_NAMES = ['leave', 'postclock', 'travel', 'officialbusiness', 'substitute', 'manager', 'postclockwitness', 'systemapproved'];

const ApproveLeaveTab: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const tabParam = searchParams.get('tab');
  const { user } = useAuth();
  const isAdminOrHr = user?.role === UserLevel.ADMIN || user?.role === UserLevel.HR;
  const pendingCounts = usePendingApprovalCounts();

  const tabLabel = (text: string, count?: number) => (
    <Badge badgeContent={count} color="error" max={99} sx={{ '& .MuiBadge-badge': { right: -4 } }}>
      {text}
    </Badge>
  );

  // Map tab parameter to index
  const getTabIndex = (tab: string | null): number => {
    switch (tab) {
      case 'leave':
        return 0;
      case 'postclock':
        return 1;
      case 'travel':
        return 2;
      case 'officialbusiness':
        return 3;
      case 'substitute':
        return 4;
      case 'manager':
        return 5;
      case 'postclockwitness':
        return 6;
      case 'systemapproved':
        return isAdminOrHr ? 7 : 4;
      default:
        return isAdminOrHr ? 0 : 4;
    }
  };

  const [tabValue, setTabValue] = useState(getTabIndex(tabParam));

  // Update tab when URL parameter changes
  useEffect(() => {
    setTabValue(getTabIndex(tabParam));
  }, [tabParam]);

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
    // Update URL parameter
    navigate(`/leave/approve?tab=${TAB_NAMES[newValue]}`, { replace: true });
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        審核中心
      </Typography>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="審核類型">
          <Tab label={tabLabel('代理審核', pendingCounts.substitute)} value={4} {...a11yProps(4)} />
          <Tab label={tabLabel('證明審核', pendingCounts.postclockwitness)} value={6} {...a11yProps(6)} />
          <Tab label={tabLabel('主管審核', pendingCounts.manager)} value={5} {...a11yProps(5)} />
          {isAdminOrHr && <Tab label={tabLabel('請假審核', pendingCounts.leave)} value={0} {...a11yProps(0)} />}
          {isAdminOrHr && <Tab label={tabLabel('補單審核', pendingCounts.postclock)} value={1} {...a11yProps(1)} />}
          {isAdminOrHr && <Tab label={tabLabel('因公免刷卡審核', pendingCounts.travel)} value={2} {...a11yProps(2)} />}
          {isAdminOrHr && <Tab label={tabLabel('外出審核', pendingCounts.officialbusiness)} value={3} {...a11yProps(3)} />}
          {isAdminOrHr && <Tab label={tabLabel('系統自動審核', pendingCounts.systemapproved)} value={7} {...a11yProps(7)} />}
        </Tabs>
      </Box>

      {isAdminOrHr && (
        <TabPanel value={tabValue} index={0}>
          <ApproveLeaveList />
        </TabPanel>
      )}
      {isAdminOrHr && (
        <TabPanel value={tabValue} index={1}>
          <ApprovePostClockList />
        </TabPanel>
      )}
      {isAdminOrHr && (
        <TabPanel value={tabValue} index={2}>
          <ApproveBusinessTripList />
        </TabPanel>
      )}
      {isAdminOrHr && (
        <TabPanel value={tabValue} index={3}>
          <ApproveOfficialBusinessTab />
        </TabPanel>
      )}
      {isAdminOrHr && (
        <TabPanel value={tabValue} index={7}>
          <SystemApprovedOfficialBusinessList />
        </TabPanel>
      )}
      <TabPanel value={tabValue} index={4}>
        <ApproveSubstituteList />
      </TabPanel>
      <TabPanel value={tabValue} index={5}>
        <ApproveManagerList />
      </TabPanel>
      <TabPanel value={tabValue} index={6}>
        <ApprovePostClockWitnessList />
      </TabPanel>
    </Box>
  );
};

export default ApproveLeaveTab;
