import { formatRoadName } from '../exposureFormat';

describe('formatRoadName', () => {
  it('turns all-caps road names into title case', () => {
    expect(formatRoadName('CLEAR WATER BAY ROAD')).toBe('Clear Water Bay Road');
    expect(formatRoadName('TSIM SHA TSUI-EAST ROAD')).toBe('Tsim Sha Tsui-East Road');
  });

  it('keeps the letter after an apostrophe lower case', () => {
    expect(formatRoadName("QUEEN'S ROAD CENTRAL")).toBe("Queen's Road Central");
    expect(formatRoadName('QUEEN’S ROAD CENTRAL')).toBe('Queen’s Road Central');
  });
});
