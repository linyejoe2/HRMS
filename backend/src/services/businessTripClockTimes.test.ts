import { BusinessTrip, Employee } from '../models';
import { BusinessTripService, parseClockTimeRegistrations } from './businessTripService';

// Trip: 2026-12-01 10:00 → 2026-12-03 15:00 (Asia/Taipei)
const TRIP_START = new Date('2026-12-01T02:00:00.000Z');
const TRIP_END = new Date('2026-12-03T07:00:00.000Z');

// Taipei wall-clock → ISO
const tpe = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+08:00`).toISOString();

const fakeTrip = (overrides: Record<string, unknown> = {}) => {
  const doc: Record<string, any> = {
    empID: 'E001',
    status: 'approved',
    tripStart: TRIP_START,
    tripEnd: TRIP_END,
    clockTimes: [],
    ...overrides
  };
  doc.save = jest.fn().mockImplementation(async () => doc);
  return doc;
};

describe('parseClockTimeRegistrations', () => {
  it('keeps clock-in and clock-out independently and stores the Taipei day', () => {
    const result = parseClockTimeRegistrations(
      [
        { date: '2026-12-01', clockIn: tpe('2026-12-01', '08:30') },
        { date: '2026-12-02', clockOut: tpe('2026-12-02', '17:30') },
        { date: '2026-12-03', clockIn: tpe('2026-12-03', '08:25'), clockOut: tpe('2026-12-03', '17:20') }
      ],
      TRIP_START,
      TRIP_END
    );

    expect(result).toEqual([
      { date: new Date('2026-11-30T16:00:00.000Z'), clockIn: new Date(tpe('2026-12-01', '08:30')) },
      { date: new Date('2026-12-01T16:00:00.000Z'), clockOut: new Date(tpe('2026-12-02', '17:30')) },
      {
        date: new Date('2026-12-02T16:00:00.000Z'),
        clockIn: new Date(tpe('2026-12-03', '08:25')),
        clockOut: new Date(tpe('2026-12-03', '17:20'))
      }
    ]);
  });

  it('drops days with nothing registered and sorts by day', () => {
    const result = parseClockTimeRegistrations(
      [
        { date: '2026-12-03', clockIn: tpe('2026-12-03', '09:00') },
        { date: '2026-12-02', clockIn: null, clockOut: '' },
        { date: '2026-12-01', clockOut: tpe('2026-12-01', '18:00') }
      ],
      TRIP_START,
      TRIP_END
    );

    expect(result.map(e => e.date!.toISOString())).toEqual([
      '2026-11-30T16:00:00.000Z',
      '2026-12-02T16:00:00.000Z'
    ]);
  });

  it('accepts an empty list (clears all registrations)', () => {
    expect(parseClockTimeRegistrations([], TRIP_START, TRIP_END)).toEqual([]);
  });

  it('rejects a day outside the trip', () => {
    expect(() =>
      parseClockTimeRegistrations([{ date: '2026-12-04', clockIn: tpe('2026-12-04', '08:30') }], TRIP_START, TRIP_END)
    ).toThrow('不在出差期間內');
    expect(() =>
      parseClockTimeRegistrations([{ date: '2026-11-30', clockIn: tpe('2026-11-30', '08:30') }], TRIP_START, TRIP_END)
    ).toThrow('不在出差期間內');
  });

  it('rejects a time that falls on a different Taipei day than its row', () => {
    // 2026-12-01T17:00Z is 2026-12-02 01:00 in Taipei
    expect(() =>
      parseClockTimeRegistrations([{ date: '2026-12-01', clockOut: '2026-12-01T17:00:00.000Z' }], TRIP_START, TRIP_END)
    ).toThrow('下班時間必須在當日');
  });

  it('rejects clock-out not after clock-in', () => {
    expect(() =>
      parseClockTimeRegistrations(
        [{ date: '2026-12-02', clockIn: tpe('2026-12-02', '17:00'), clockOut: tpe('2026-12-02', '08:30') }],
        TRIP_START,
        TRIP_END
      )
    ).toThrow('下班時間必須晚於上班時間');
  });

  it('rejects duplicate days and malformed input', () => {
    expect(() =>
      parseClockTimeRegistrations(
        [
          { date: '2026-12-02', clockIn: tpe('2026-12-02', '08:30') },
          { date: '2026-12-02', clockOut: tpe('2026-12-02', '17:30') }
        ],
        TRIP_START,
        TRIP_END
      )
    ).toThrow('重複登記');
    expect(() => parseClockTimeRegistrations([{ date: '2026/12/02' }], TRIP_START, TRIP_END)).toThrow('格式錯誤');
    expect(() => parseClockTimeRegistrations(undefined as never, TRIP_START, TRIP_END)).toThrow('格式錯誤');
    expect(() =>
      parseClockTimeRegistrations([{ date: '2026-12-02', clockIn: 'not-a-time' }], TRIP_START, TRIP_END)
    ).toThrow('上班時間格式錯誤');
  });
});

describe('BusinessTripService clock-time registration', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates a trip with nothing registered, ignoring any clockTimes sent', async () => {
    jest.spyOn(Employee, 'findOne').mockResolvedValue({ name: '王小明', department: 'D1' } as never);
    const save = jest.spyOn(BusinessTrip.prototype, 'save').mockImplementation(async function (this: any) {
      return this;
    });

    const saved: any = await BusinessTripService.createBusinessTripRequest('E001', {
      destination: '台北',
      purpose: '拜訪客戶',
      tripStart: TRIP_START.toISOString(),
      tripEnd: TRIP_END.toISOString(),
      clockTimes: [{ clockIn: tpe('2026-12-01', '08:30'), clockOut: tpe('2026-12-01', '17:30') }]
    } as never);

    expect(save).toHaveBeenCalledTimes(1);
    expect(saved.clockTimes).toHaveLength(0);
    expect(saved.clockTimesRegistered).toBe(true);
  });

  it('replaces registrations and marks the trip as using the registration rule', async () => {
    const doc = fakeTrip({
      clockTimes: [{ clockIn: new Date(tpe('2026-12-01', '08:00')), clockOut: new Date(tpe('2026-12-01', '17:00')) }]
    });
    jest.spyOn(BusinessTrip, 'findById').mockResolvedValue(doc as never);

    const saved: any = await BusinessTripService.updateClockTimes('id', 'E001', [
      { date: '2026-12-02', clockIn: tpe('2026-12-02', '08:30') }
    ]);

    expect(saved.clockTimes).toEqual([
      { date: new Date('2026-12-01T16:00:00.000Z'), clockIn: new Date(tpe('2026-12-02', '08:30')) }
    ]);
    expect(saved.clockTimesRegistered).toBe(true);
    expect(doc.save).toHaveBeenCalledTimes(1);
  });

  it('allows clearing everything with an empty list', async () => {
    const doc = fakeTrip({ clockTimes: [{ date: new Date(), clockIn: new Date() }], clockTimesRegistered: true });
    jest.spyOn(BusinessTrip, 'findById').mockResolvedValue(doc as never);

    const saved: any = await BusinessTripService.updateClockTimes('id', 'E001', []);

    expect(saved.clockTimes).toEqual([]);
  });

  it('only lets the applicant register', async () => {
    const doc = fakeTrip();
    jest.spyOn(BusinessTrip, 'findById').mockResolvedValue(doc as never);

    await expect(BusinessTripService.updateClockTimes('id', 'E999', [])).rejects.toThrow('只有申請人');
    expect(doc.save).not.toHaveBeenCalled();
  });

  it.each(['rejected', 'cancel'])('blocks registration on a %s trip', async (status) => {
    const doc = fakeTrip({ status });
    jest.spyOn(BusinessTrip, 'findById').mockResolvedValue(doc as never);

    await expect(BusinessTripService.updateClockTimes('id', 'E001', [])).rejects.toThrow('無法修改上下班時間');
    expect(doc.save).not.toHaveBeenCalled();
  });

  it('does not save when the submission is invalid', async () => {
    const doc = fakeTrip();
    jest.spyOn(BusinessTrip, 'findById').mockResolvedValue(doc as never);

    await expect(
      BusinessTripService.updateClockTimes('id', 'E001', [{ date: '2026-12-09', clockIn: tpe('2026-12-09', '08:30') }])
    ).rejects.toThrow('不在出差期間內');
    expect(doc.save).not.toHaveBeenCalled();
  });
});
