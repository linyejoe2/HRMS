import { Tooltip } from '@mui/material';
import { GetApp as DownloadIcon } from '@mui/icons-material';
import { GridActionsCellItem } from '@mui/x-data-grid';
import { RequestByType, RequestDocxType, downloadRequestDocx, getDownloadLabel } from '@/utils/requestDocxDownload';

/** DataGrid row action that downloads the request's DOCX form (always enabled, any status). */
export const downloadRequestAction = <K extends RequestDocxType>(type: K, request: RequestByType[K]) => (
  <GridActionsCellItem
    key="download"
    icon={
      <Tooltip title={getDownloadLabel(type)}>
        <DownloadIcon color="primary" />
      </Tooltip>
    }
    label={getDownloadLabel(type)}
    onClick={() => downloadRequestDocx(type, request)}
  />
);
