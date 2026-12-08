import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import dayjs from 'dayjs';

export const validateRequest = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error } = schema.validate(req.body);
    
    if (error) {
      const errorMessage = error.details.map(detail => detail.message).join(', ');
      res.status(400).json({ error: true, message: errorMessage });
      return;
    }
    
    next();
  };
};

// 登入驗證
export const loginSchema = Joi.object({
  empID: Joi.string().required().messages({
    'string.empty': '員工編號為必填項目',
    'any.required': '員工編號為必填項目'
  }),
  password: Joi.string().min(6).required().messages({
    'string.empty': '密碼為必填項目',
    'string.min': '密碼至少需要 6 個字元',
    'any.required': '密碼為必填項目'
  })
});

// 註冊驗證
export const registerSchema = Joi.object({
  empID: Joi.string().required().messages({
    'string.empty': '員工編號為必填項目',
    'any.required': '員工編號為必填項目'
  }),
  password: Joi.string().min(6).required().messages({
    'string.empty': '密碼為必填項目',
    'string.min': '密碼至少需要 6 個字元',
    'any.required': '密碼為必填項目'
  }),
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': '兩次輸入的密碼不一致',
    'any.required': '請再次確認密碼'
  })
});

// 公開 API：查詢請假時數驗證
export const publicLeaveRecordsSchema = Joi.object({
  year: Joi.number().integer().min(2000).max(2100).required().messages({
    'number.base': 'year 必須為數字',
    'any.required': 'year 為必填項目'
  }),
  month: Joi.number().integer().min(1).max(12).required().messages({
    'number.base': 'month 必須為數字',
    'number.min': 'month 必須介於 1 到 12 之間',
    'number.max': 'month 必須介於 1 到 12 之間',
    'any.required': 'month 為必填項目'
  })
});

// 公開 API：依日期範圍查詢請假時數驗證
export const publicLeaveRecordsByRangeSchema = Joi.object({
  startDate: Joi.string().isoDate().required().messages({
    'string.isoDate': 'startDate 必須是有效的 ISO 日期格式',
    'any.required': 'startDate 為必填項目'
  }),
  endDate: Joi.string().isoDate().required().messages({
    'string.isoDate': 'endDate 必須是有效的 ISO 日期格式',
    'any.required': 'endDate 為必填項目'
  })
}).custom((value, helpers) => {
  if (dayjs(value.endDate).isBefore(dayjs(value.startDate))) {
    return helpers.error('date.range');
  }
  return value;
}).messages({
  'date.range': 'endDate 不能早於 startDate'
});

// 更新個人資料驗證
export const updateProfileSchema = Joi.object({
  department: Joi.string().optional()
}).min(1);

export const LEAVE_TYPES = [
  '婚假', '喪假', '事假', '普通傷病假', '特別休假', '生理假', '公傷病假', '公假',
  '產假', '產檢假', '陪產檢及陪產假', '安胎休養請假', '育嬰留職停薪', '返台假'
];

// 請假申請驗證
export const leaveRequestSchema = Joi.object({
  leaveType: Joi.string().valid(...LEAVE_TYPES).required().messages({
    'string.empty': '請假類型為必填項目',
    'any.required': '請假類型為必填項目'
  }),
  reason: Joi.string().optional().allow(''),
  leaveStart: Joi.string().isoDate().required().messages({
    'string.empty': '開始日期為必填項目',
    'string.isoDate': '開始日期必須是有效的 ISO 日期格式',
    'any.required': '開始日期為必填項目'
  }),
  leaveEnd: Joi.string().isoDate().required().messages({
    'string.empty': '結束日期為必填項目',
    'string.isoDate': '結束日期必須是有效的 ISO 日期格式',
    'any.required': '結束日期為必填項目'
  }),
  substitute: Joi.string().required().messages({
    'string.empty': '請選擇代理人',
    'any.required': '請選擇代理人'
  }),
  // Only honored server-side when the caller is hr/admin; ignored for self-serve requests.
  empID: Joi.string().optional(),
  rejectionReason: Joi.optional()
});

export const validateLeaveRequest = validateRequest(leaveRequestSchema);
