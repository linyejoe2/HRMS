import dayjs, { Dayjs } from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import {
  BusinessTripClockTime,
  BusinessTripClockTimeRegistration,
  BusinessTripRequest
} from '../types';

dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = 'Asia/Taipei';

export const TRIP_SOURCE = '因公免刷卡';
export const UNREGISTERED_SOURCE = '因公未登記';

type TripLike = Pick<BusinessTripRequest, 'tripStart' | 'tripEnd' | 'clockTimes' | 'clockTimesRegistered'>;

const tpe = (value: string | Date | Dayjs) => dayjs(value).tz(TZ);

/** Taipei calendar day of a timestamp, as 'YYYY-MM-DD'. */
export const dayKey = (value: string | Date | Dayjs): string => tpe(value).format('YYYY-MM-DD');

/** Every Taipei calendar day the trip touches, first to last, as 'YYYY-MM-DD'. */
export const listTripDays = (tripStart: string, tripEnd: string): string[] => {
  const last = tpe(tripEnd).startOf('day');
  const days: string[] = [];
  for (let cursor = tpe(tripStart).startOf('day'); !cursor.isAfter(last); cursor = cursor.add(1, 'day')) {
    days.push(cursor.format('YYYY-MM-DD'));
  }
  return days;
};

/** The day an entry belongs to: its `date`, or — on legacy entries — the day of its clock-in/out. */
export const entryDayKey = (entry: BusinessTripClockTime): string | undefined => {
  const ref = entry.date ?? entry.clockIn ?? entry.clockOut;
  return ref ? dayKey(ref) : undefined;
};

export interface ClockRegistrationRow {
  date: string; // 'YYYY-MM-DD' (Taipei)
  clockIn?: string; // ISO
  clockOut?: string; // ISO
}

/** One row per trip day, pre-filled with whatever has been registered for that day. */
export const buildRegistrationRows = (trip: TripLike): ClockRegistrationRow[] => {
  const byDay = new Map<string, BusinessTripClockTime>();
  (trip.clockTimes ?? []).forEach(entry => {
    const key = entryDayKey(entry);
    if (key) byDay.set(key, entry);
  });
  return listTripDays(trip.tripStart, trip.tripEnd).map(date => ({
    date,
    clockIn: byDay.get(date)?.clockIn,
    clockOut: byDay.get(date)?.clockOut
  }));
};

/**
 * Rows for read-only views (Excel, detail modal): every trip day for registration-rule
 * trips (blank = not registered), otherwise just the legacy recorded entries.
 */
export const getClockTimeDisplayRows = (trip: TripLike): ClockRegistrationRow[] => {
  if (trip.clockTimesRegistered) return buildRegistrationRows(trip);
  return (trip.clockTimes ?? []).flatMap(entry => {
    const date = entryDayKey(entry);
    return date ? [{ date, clockIn: entry.clockIn, clockOut: entry.clockOut }] : [];
  });
};

export const isRegistrationRowInvalid = (row: ClockRegistrationRow): boolean =>
  !!row.clockIn && !!row.clockOut && !dayjs(row.clockOut).isAfter(dayjs(row.clockIn));

/** Request body for the registration endpoint: days with nothing registered are omitted. */
export const toRegistrationPayload = (rows: ClockRegistrationRow[]): BusinessTripClockTimeRegistration[] =>
  rows
    .filter(row => row.clockIn || row.clockOut)
    .map(row => ({
      date: row.date,
      ...(row.clockIn && { clockIn: row.clockIn }),
      ...(row.clockOut && { clockOut: row.clockOut })
    }));

/** Puts a picked wall-clock time (HH:mm) on the row's Taipei day; null clears it. */
export const combineDayAndTime = (date: string, time: Dayjs | null): string | undefined =>
  time && time.isValid() ? dayjs.tz(`${date} ${time.format('HH:mm')}`, TZ).toISOString() : undefined;

export const formatClockTime = (iso?: string): string => (iso ? tpe(iso).format('HH:mm') : '');

const WEEKDAY_NAMES = ['日', '一', '二', '三', '四', '五', '六'];

/** e.g. '2026/12/01（二）' */
export const formatTripDay = (date: string): string => {
  const day = dayjs.tz(date, TZ);
  return `${day.format('YYYY/MM/DD')}（${WEEKDAY_NAMES[day.day()]}）`;
};

export const isWeekendDay = (date: string): boolean => {
  const weekday = dayjs.tz(date, TZ).day();
  return weekday === 0 || weekday === 6;
};

export interface AttendanceRecordLike {
  clockInTime?: string;
  clockOutTime?: string;
  clockInSource?: string;
  clockOutSource?: string;
}

export interface TripAttendanceOptions {
  workStart: { hour: number; minute: number };
  workEnd: { hour: number; minute: number };
  /** Weekend or holiday — unregistered such days don't get a placeholder row. */
  isNonWorkDay: (date: string) => boolean;
  /** Today, 'YYYY-MM-DD' (Taipei) — unregistered future days don't get a placeholder row. */
  today: string;
}

const mergeClockIn = (record: AttendanceRecordLike, time: Dayjs) => {
  if (!record.clockInTime || dayjs(record.clockInTime).isAfter(time)) {
    record.clockInTime = time.toISOString();
    record.clockInSource = TRIP_SOURCE;
  }
};

const mergeClockOut = (record: AttendanceRecordLike, time: Dayjs) => {
  if (!record.clockOutTime || dayjs(record.clockOutTime).isBefore(time)) {
    record.clockOutTime = time.toISOString();
    record.clockOutSource = TRIP_SOURCE;
  }
};

/**
 * Merges one approved business trip into the attendance records (earliest clock-in /
 * latest clock-out wins against card punches and 補單).
 *
 * Registration-rule trips: only what the employee registered counts. Every past/today
 * workday of the trip gets a row, and a side with no time from any source is labelled
 * 「因公未登記」 so HR can tell it apart from a plain absence.
 *
 * Legacy trips keep their original behaviour: recorded clockTimes if any, otherwise the
 * whole trip span bounded by standard work hours.
 */
export const applyBusinessTripToAttendance = (
  trip: TripLike,
  getRecord: (date: string) => AttendanceRecordLike,
  options: TripAttendanceOptions
): void => {
  const entries = trip.clockTimes ?? [];

  if (trip.clockTimesRegistered) {
    const byDay = new Map<string, BusinessTripClockTime>();
    entries.forEach(entry => {
      const key = entryDayKey(entry);
      if (key) byDay.set(key, entry);
    });

    listTripDays(trip.tripStart, trip.tripEnd).forEach(date => {
      const entry = byDay.get(date);
      if (!entry && (options.isNonWorkDay(date) || date > options.today)) return;

      const record = getRecord(date);
      if (entry?.clockIn) mergeClockIn(record, tpe(entry.clockIn));
      if (entry?.clockOut) mergeClockOut(record, tpe(entry.clockOut));
      if (!record.clockInTime) record.clockInSource = UNREGISTERED_SOURCE;
      if (!record.clockOutTime) record.clockOutSource = UNREGISTERED_SOURCE;
    });
    return;
  }

  if (entries.length > 0) {
    entries.forEach(entry => {
      const date = entryDayKey(entry);
      if (!date) return;
      const record = getRecord(date);
      if (entry.clockIn) mergeClockIn(record, tpe(entry.clockIn));
      if (entry.clockOut) mergeClockOut(record, tpe(entry.clockOut));
    });
    return;
  }

  // Legacy trip with nothing recorded: assume the trip covered each day's work hours —
  // the actual start/end time on the first/last day, standard hours in between.
  const tripStart = tpe(trip.tripStart);
  const tripEnd = tpe(trip.tripEnd);
  const days = listTripDays(trip.tripStart, trip.tripEnd);
  days.forEach((date, index) => {
    const day = dayjs.tz(date, TZ);
    const segmentStart = index === 0
      ? tripStart
      : day.hour(options.workStart.hour).minute(options.workStart.minute);
    const segmentEnd = index === days.length - 1
      ? tripEnd
      : day.hour(options.workEnd.hour).minute(options.workEnd.minute);
    const record = getRecord(date);
    mergeClockIn(record, segmentStart);
    mergeClockOut(record, segmentEnd);
  });
};
