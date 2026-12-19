import type { TeamCode } from '../../shared/types';

export interface IPL2025LeagueFixture {
  matchNumber: number;
  date: string;
  timeIST: string;
  homeCode: TeamCode;
  awayCode: TeamCode;
  venue: string;
  city: string;
  historicalResult?: string | null;
}

export interface IPL2025PlayoffSlot {
  stage: 'Qualifier 1' | 'Eliminator' | 'Qualifier 2' | 'Final';
  date: string;
  timeIST: string;
  venue: string;
  city: string;
  historicalResult?: string | null;
}

/**
 * Official TATA IPL 2025 revised league schedule (70 matches, 14 per franchise).
 * Reflects the BCCI-revised May 2025 restart dates and relocated neutral venues.
 * Simulated match results in IPL ARENA are always stored and labelled separately
 * from real-world reference notes.
 */
export const IPL_2025_LEAGUE_FIXTURES: IPL2025LeagueFixture[] = [
  { matchNumber: 1, date: '2025-03-22', timeIST: '7:30 PM IST', homeCode: 'KKR', awayCode: 'RCB', venue: 'Eden Gardens', city: 'Kolkata' },
  { matchNumber: 2, date: '2025-03-23', timeIST: '3:30 PM IST', homeCode: 'SRH', awayCode: 'RR', venue: 'Rajiv Gandhi International Stadium', city: 'Hyderabad' },
  { matchNumber: 3, date: '2025-03-23', timeIST: '7:30 PM IST', homeCode: 'CSK', awayCode: 'MI', venue: 'M. A. Chidambaram Stadium', city: 'Chennai' },
  { matchNumber: 4, date: '2025-03-24', timeIST: '7:30 PM IST', homeCode: 'DC', awayCode: 'LSG', venue: 'ACA-VDCA Cricket Stadium', city: 'Visakhapatnam' },
  { matchNumber: 5, date: '2025-03-25', timeIST: '7:30 PM IST', homeCode: 'GT', awayCode: 'PBKS', venue: 'Narendra Modi Stadium', city: 'Ahmedabad' },
  { matchNumber: 6, date: '2025-03-26', timeIST: '7:30 PM IST', homeCode: 'RR', awayCode: 'KKR', venue: 'Barsapara Cricket Stadium', city: 'Guwahati' },
  { matchNumber: 7, date: '2025-03-27', timeIST: '7:30 PM IST', homeCode: 'SRH', awayCode: 'LSG', venue: 'Rajiv Gandhi International Stadium', city: 'Hyderabad' },
  { matchNumber: 8, date: '2025-03-28', timeIST: '7:30 PM IST', homeCode: 'CSK', awayCode: 'RCB', venue: 'M. A. Chidambaram Stadium', city: 'Chennai' },
  { matchNumber: 9, date: '2025-03-29', timeIST: '7:30 PM IST', homeCode: 'GT', awayCode: 'MI', venue: 'Narendra Modi Stadium', city: 'Ahmedabad' },
  { matchNumber: 10, date: '2025-03-30', timeIST: '3:30 PM IST', homeCode: 'DC', awayCode: 'SRH', venue: 'ACA-VDCA Cricket Stadium', city: 'Visakhapatnam' },
  { matchNumber: 11, date: '2025-03-30', timeIST: '7:30 PM IST', homeCode: 'RR', awayCode: 'CSK', venue: 'Barsapara Cricket Stadium', city: 'Guwahati' },
  { matchNumber: 12, date: '2025-03-31', timeIST: '7:30 PM IST', homeCode: 'MI', awayCode: 'KKR', venue: 'Wankhede Stadium', city: 'Mumbai' },
  { matchNumber: 13, date: '2025-04-01', timeIST: '7:30 PM IST', homeCode: 'LSG', awayCode: 'PBKS', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
  { matchNumber: 14, date: '2025-04-02', timeIST: '7:30 PM IST', homeCode: 'RCB', awayCode: 'GT', venue: 'M. Chinnaswamy Stadium', city: 'Bengaluru' },
  { matchNumber: 15, date: '2025-04-03', timeIST: '7:30 PM IST', homeCode: 'KKR', awayCode: 'SRH', venue: 'Eden Gardens', city: 'Kolkata' },
  { matchNumber: 16, date: '2025-04-04', timeIST: '7:30 PM IST', homeCode: 'LSG', awayCode: 'MI', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
  { matchNumber: 17, date: '2025-04-05', timeIST: '3:30 PM IST', homeCode: 'CSK', awayCode: 'DC', venue: 'M. A. Chidambaram Stadium', city: 'Chennai' },
  { matchNumber: 18, date: '2025-04-05', timeIST: '7:30 PM IST', homeCode: 'PBKS', awayCode: 'RR', venue: 'Maharaja Yadavindra Singh International Cricket Stadium', city: 'Mullanpur' },
  { matchNumber: 19, date: '2025-04-08', timeIST: '3:30 PM IST', homeCode: 'KKR', awayCode: 'LSG', venue: 'Eden Gardens', city: 'Kolkata' },
  { matchNumber: 20, date: '2025-04-06', timeIST: '7:30 PM IST', homeCode: 'SRH', awayCode: 'GT', venue: 'Rajiv Gandhi International Stadium', city: 'Hyderabad' },
  { matchNumber: 21, date: '2025-04-07', timeIST: '7:30 PM IST', homeCode: 'MI', awayCode: 'RCB', venue: 'Wankhede Stadium', city: 'Mumbai' },
  { matchNumber: 22, date: '2025-04-08', timeIST: '7:30 PM IST', homeCode: 'PBKS', awayCode: 'CSK', venue: 'Maharaja Yadavindra Singh International Cricket Stadium', city: 'Mullanpur' },
  { matchNumber: 23, date: '2025-04-09', timeIST: '7:30 PM IST', homeCode: 'GT', awayCode: 'RR', venue: 'Narendra Modi Stadium', city: 'Ahmedabad' },
  { matchNumber: 24, date: '2025-04-10', timeIST: '7:30 PM IST', homeCode: 'RCB', awayCode: 'DC', venue: 'M. Chinnaswamy Stadium', city: 'Bengaluru' },
  { matchNumber: 25, date: '2025-04-11', timeIST: '7:30 PM IST', homeCode: 'CSK', awayCode: 'KKR', venue: 'M. A. Chidambaram Stadium', city: 'Chennai' },
  { matchNumber: 26, date: '2025-04-12', timeIST: '3:30 PM IST', homeCode: 'LSG', awayCode: 'GT', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
  { matchNumber: 27, date: '2025-04-12', timeIST: '7:30 PM IST', homeCode: 'SRH', awayCode: 'PBKS', venue: 'Rajiv Gandhi International Stadium', city: 'Hyderabad' },
  { matchNumber: 28, date: '2025-04-13', timeIST: '3:30 PM IST', homeCode: 'RR', awayCode: 'RCB', venue: 'Sawai Mansingh Stadium', city: 'Jaipur' },
  { matchNumber: 29, date: '2025-04-13', timeIST: '7:30 PM IST', homeCode: 'DC', awayCode: 'MI', venue: 'Arun Jaitley Stadium', city: 'Delhi' },
  { matchNumber: 30, date: '2025-04-14', timeIST: '7:30 PM IST', homeCode: 'LSG', awayCode: 'CSK', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
  { matchNumber: 31, date: '2025-04-15', timeIST: '7:30 PM IST', homeCode: 'PBKS', awayCode: 'KKR', venue: 'Maharaja Yadavindra Singh International Cricket Stadium', city: 'Mullanpur' },
  { matchNumber: 32, date: '2025-04-16', timeIST: '7:30 PM IST', homeCode: 'DC', awayCode: 'RR', venue: 'Arun Jaitley Stadium', city: 'Delhi' },
  { matchNumber: 33, date: '2025-04-17', timeIST: '7:30 PM IST', homeCode: 'MI', awayCode: 'SRH', venue: 'Wankhede Stadium', city: 'Mumbai' },
  { matchNumber: 34, date: '2025-04-18', timeIST: '7:30 PM IST', homeCode: 'RCB', awayCode: 'PBKS', venue: 'M. Chinnaswamy Stadium', city: 'Bengaluru' },
  { matchNumber: 35, date: '2025-04-19', timeIST: '3:30 PM IST', homeCode: 'GT', awayCode: 'DC', venue: 'Narendra Modi Stadium', city: 'Ahmedabad' },
  { matchNumber: 36, date: '2025-04-19', timeIST: '7:30 PM IST', homeCode: 'RR', awayCode: 'LSG', venue: 'Sawai Mansingh Stadium', city: 'Jaipur' },
  { matchNumber: 37, date: '2025-04-20', timeIST: '3:30 PM IST', homeCode: 'PBKS', awayCode: 'RCB', venue: 'Maharaja Yadavindra Singh International Cricket Stadium', city: 'Mullanpur' },
  { matchNumber: 38, date: '2025-04-20', timeIST: '7:30 PM IST', homeCode: 'MI', awayCode: 'CSK', venue: 'Wankhede Stadium', city: 'Mumbai' },
  { matchNumber: 39, date: '2025-04-21', timeIST: '7:30 PM IST', homeCode: 'KKR', awayCode: 'GT', venue: 'Eden Gardens', city: 'Kolkata' },
  { matchNumber: 40, date: '2025-04-22', timeIST: '7:30 PM IST', homeCode: 'LSG', awayCode: 'DC', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
  { matchNumber: 41, date: '2025-04-23', timeIST: '7:30 PM IST', homeCode: 'SRH', awayCode: 'MI', venue: 'Rajiv Gandhi International Stadium', city: 'Hyderabad' },
  { matchNumber: 42, date: '2025-04-24', timeIST: '7:30 PM IST', homeCode: 'RCB', awayCode: 'RR', venue: 'M. Chinnaswamy Stadium', city: 'Bengaluru' },
  { matchNumber: 43, date: '2025-04-25', timeIST: '7:30 PM IST', homeCode: 'CSK', awayCode: 'SRH', venue: 'M. A. Chidambaram Stadium', city: 'Chennai' },
  { matchNumber: 44, date: '2025-04-26', timeIST: '7:30 PM IST', homeCode: 'KKR', awayCode: 'PBKS', venue: 'Eden Gardens', city: 'Kolkata' },
  { matchNumber: 45, date: '2025-04-27', timeIST: '3:30 PM IST', homeCode: 'MI', awayCode: 'LSG', venue: 'Wankhede Stadium', city: 'Mumbai' },
  { matchNumber: 46, date: '2025-04-27', timeIST: '7:30 PM IST', homeCode: 'DC', awayCode: 'RCB', venue: 'Arun Jaitley Stadium', city: 'Delhi' },
  { matchNumber: 47, date: '2025-04-28', timeIST: '7:30 PM IST', homeCode: 'RR', awayCode: 'GT', venue: 'Sawai Mansingh Stadium', city: 'Jaipur' },
  { matchNumber: 48, date: '2025-04-29', timeIST: '7:30 PM IST', homeCode: 'DC', awayCode: 'KKR', venue: 'Arun Jaitley Stadium', city: 'Delhi' },
  { matchNumber: 49, date: '2025-04-30', timeIST: '7:30 PM IST', homeCode: 'CSK', awayCode: 'PBKS', venue: 'M. A. Chidambaram Stadium', city: 'Chennai' },
  { matchNumber: 50, date: '2025-05-01', timeIST: '7:30 PM IST', homeCode: 'RR', awayCode: 'MI', venue: 'Sawai Mansingh Stadium', city: 'Jaipur' },
  { matchNumber: 51, date: '2025-05-02', timeIST: '7:30 PM IST', homeCode: 'GT', awayCode: 'SRH', venue: 'Narendra Modi Stadium', city: 'Ahmedabad' },
  { matchNumber: 52, date: '2025-05-03', timeIST: '7:30 PM IST', homeCode: 'RCB', awayCode: 'CSK', venue: 'M. Chinnaswamy Stadium', city: 'Bengaluru' },
  { matchNumber: 53, date: '2025-05-04', timeIST: '3:30 PM IST', homeCode: 'KKR', awayCode: 'RR', venue: 'Eden Gardens', city: 'Kolkata' },
  { matchNumber: 54, date: '2025-05-04', timeIST: '7:30 PM IST', homeCode: 'PBKS', awayCode: 'LSG', venue: 'HPCA Stadium', city: 'Dharamsala' },
  { matchNumber: 55, date: '2025-05-05', timeIST: '7:30 PM IST', homeCode: 'SRH', awayCode: 'DC', venue: 'Rajiv Gandhi International Stadium', city: 'Hyderabad' },
  { matchNumber: 56, date: '2025-05-06', timeIST: '7:30 PM IST', homeCode: 'MI', awayCode: 'GT', venue: 'Wankhede Stadium', city: 'Mumbai' },
  { matchNumber: 57, date: '2025-05-07', timeIST: '7:30 PM IST', homeCode: 'KKR', awayCode: 'CSK', venue: 'Eden Gardens', city: 'Kolkata' },
  { matchNumber: 58, date: '2025-05-17', timeIST: '7:30 PM IST', homeCode: 'RCB', awayCode: 'KKR', venue: 'M. Chinnaswamy Stadium', city: 'Bengaluru' },
  { matchNumber: 59, date: '2025-05-18', timeIST: '3:30 PM IST', homeCode: 'RR', awayCode: 'PBKS', venue: 'Sawai Mansingh Stadium', city: 'Jaipur' },
  { matchNumber: 60, date: '2025-05-18', timeIST: '7:30 PM IST', homeCode: 'DC', awayCode: 'GT', venue: 'Arun Jaitley Stadium', city: 'Delhi' },
  { matchNumber: 61, date: '2025-05-19', timeIST: '7:30 PM IST', homeCode: 'LSG', awayCode: 'SRH', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
  { matchNumber: 62, date: '2025-05-20', timeIST: '7:30 PM IST', homeCode: 'CSK', awayCode: 'RR', venue: 'Arun Jaitley Stadium', city: 'Delhi' },
  { matchNumber: 63, date: '2025-05-21', timeIST: '7:30 PM IST', homeCode: 'MI', awayCode: 'DC', venue: 'Wankhede Stadium', city: 'Mumbai' },
  { matchNumber: 64, date: '2025-05-22', timeIST: '7:30 PM IST', homeCode: 'GT', awayCode: 'LSG', venue: 'Narendra Modi Stadium', city: 'Ahmedabad' },
  { matchNumber: 65, date: '2025-05-23', timeIST: '7:30 PM IST', homeCode: 'RCB', awayCode: 'SRH', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
  { matchNumber: 66, date: '2025-05-24', timeIST: '7:30 PM IST', homeCode: 'PBKS', awayCode: 'DC', venue: 'Sawai Mansingh Stadium', city: 'Jaipur' },
  { matchNumber: 67, date: '2025-05-25', timeIST: '3:30 PM IST', homeCode: 'GT', awayCode: 'CSK', venue: 'Narendra Modi Stadium', city: 'Ahmedabad' },
  { matchNumber: 68, date: '2025-05-25', timeIST: '7:30 PM IST', homeCode: 'SRH', awayCode: 'KKR', venue: 'Arun Jaitley Stadium', city: 'Delhi' },
  { matchNumber: 69, date: '2025-05-26', timeIST: '7:30 PM IST', homeCode: 'PBKS', awayCode: 'MI', venue: 'Sawai Mansingh Stadium', city: 'Jaipur' },
  { matchNumber: 70, date: '2025-05-27', timeIST: '7:30 PM IST', homeCode: 'LSG', awayCode: 'RCB', venue: 'BRSABV Ekana Cricket Stadium', city: 'Lucknow' },
];

export const IPL_2025_PLAYOFF_SLOTS: IPL2025PlayoffSlot[] = [
  {
    stage: 'Qualifier 1',
    date: '2025-05-29',
    timeIST: '7:30 PM IST',
    venue: 'Maharaja Yadavindra Singh International Cricket Stadium',
    city: 'Mullanpur',
    historicalResult: 'RCB 106/2 beat PBKS 101 by 8 wkts',
  },
  {
    stage: 'Eliminator',
    date: '2025-05-30',
    timeIST: '7:30 PM IST',
    venue: 'Maharaja Yadavindra Singh International Cricket Stadium',
    city: 'Mullanpur',
    historicalResult: 'MI beat GT 208/6 by 20 runs',
  },
  {
    stage: 'Qualifier 2',
    date: '2025-06-01',
    timeIST: '7:30 PM IST',
    venue: 'Narendra Modi Stadium',
    city: 'Ahmedabad',
    historicalResult: 'PBKS 207/5 beat MI 203/6 by 5 wkts',
  },
  {
    stage: 'Final',
    date: '2025-06-03',
    timeIST: '7:30 PM IST',
    venue: 'Narendra Modi Stadium',
    city: 'Ahmedabad',
    historicalResult: 'RCB 190/9 beat PBKS 184/7 by 6 runs',
  },
];
