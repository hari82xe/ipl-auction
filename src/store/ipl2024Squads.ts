// Verified original IPL 2024 franchise squads & default 4-player retention selections
// for the IPL 2025 Mega Auction (₹120 Cr budget per franchise, 4 retentions per team).
// Zero duplicate player assignments across franchises.

import type { Player, TeamCode } from '../../shared/types';

export const MEGA_2025_BUDGET_LAKH = 12000; // ₹120 Cr
export const HARD_MAX_BID_LAKH = 2000; // ₹20 Cr strict client ceiling
export const DEFAULT_RETENTION_SLOTS_LAKH: [number, number, number, number] = [
  1800, // Retention #1: ₹18 Cr
  1400, // Retention #2: ₹14 Cr
  1100, // Retention #3: ₹11 Cr
  800,  // Retention #4: ₹8 Cr  (Total ₹51 Cr -> ₹69 Cr remaining auction purse)
];

/** Authentic original 2024 IPL franchise squads (no duplicate names across teams). */
export const IPL_2024_SQUADS: Record<TeamCode, string[]> = {
  RCB: [
    'Virat Kohli',
    'Faf du Plessis',
    'Rajat Patidar',
    'Glenn Maxwell',
    'Cameron Green',
    'Mohammed Siraj',
    'Yash Dayal',
    'Will Jacks',
    'Mahipal Lomror',
    'Anuj Rawat',
    'Lockie Ferguson',
    'Swapnil Singh',
    'Vijaykumar Vyshak',
    'Karn Sharma',
    'Alzarri Joseph',
    'Suyash Sharma',
    'Akash Deep',
  ],
  CSK: [
    'Ruturaj Gaikwad',
    'MS Dhoni',
    'Ravindra Jadeja',
    'Shivam Dube',
    'Matheesha Pathirana',
    'Devon Conway',
    'Rachin Ravindra',
    'Daryl Mitchell',
    'Moeen Ali',
    'Deepak Chahar',
    'Tushar Deshpande',
    'Shardul Thakur',
    'Maheesh Theekshana',
    'Mustafizur Rahman',
    'Mitchell Santner',
    'Sameer Rizvi',
    'Shaik Rasheed',
    'Mukesh Choudhary',
    'Simarjeet Singh',
  ],
  MI: [
    'Jasprit Bumrah',
    'Suryakumar Yadav',
    'Hardik Pandya',
    'Rohit Sharma',
    'Ishan Kishan',
    'Tilak Varma',
    'Tim David',
    'Nehal Wadhera',
    'Naman Dhir',
    'Gerald Coetzee',
    'Nuwan Thushara',
    'Dewald Brevis',
    'Romario Shepherd',
    'Kwena Maphaka',
    'Arjun Tendulkar',
    'Luke Wood',
    'Piyush Chawla',
    'Anshul Kamboj',
    'Shreyas Gopal',
  ],
  KKR: [
    'Shreyas Iyer',
    'Rinku Singh',
    'Sunil Narine',
    'Andre Russell',
    'Varun Chakravarthy',
    'Venkatesh Iyer',
    'Phil Salt',
    'Mitchell Starc',
    'Harshit Rana',
    'Nitish Rana',
    'Rahmanullah Gurbaz',
    'Ramandeep Singh',
    'Vaibhav Arora',
    'Angkrish Raghuvanshi',
    'Manish Pandey',
    'Anukul Roy',
    'Chetan Sakariya',
    'Mujeeb Ur Rahman',
    'Dushmantha Chameera',
  ],
  SRH: [
    'Pat Cummins',
    'Travis Head',
    'Heinrich Klaasen',
    'Abhishek Sharma',
    'Nitish Kumar Reddy',
    'Bhuvneshwar Kumar',
    'T Natarajan',
    'Aiden Markram',
    'Glenn Phillips',
    'Shahbaz Ahmed',
    'Washington Sundar',
    'Marco Jansen',
    'Abdul Samad',
    'Rahul Tripathi',
    'Jaydev Unadkat',
    'Mayank Agarwal',
    'Umran Malik',
    'Mayank Markande',
    'Fazalhaq Farooqi',
  ],
  RR: [
    'Sanju Samson',
    'Yashasvi Jaiswal',
    'Riyan Parag',
    'Dhruv Jurel',
    'Shimron Hetmyer',
    'Jos Buttler',
    'Trent Boult',
    'Yuzvendra Chahal',
    'Sandeep Sharma',
    'Avesh Khan',
    'Rovman Powell',
    'Nandre Burger',
    'Kuldip Sen',
    'Shubham Dubey',
    'Donovan Ferreira',
    'Adam Zampa',
    'Navdeep Saini',
    'Tom Banton',
  ],
  DC: [
    'Rishabh Pant',
    'Axar Patel',
    'Kuldeep Yadav',
    'Tristan Stubbs',
    'Abishek Porel',
    'Jake Fraser-McGurk',
    'Mitchell Marsh',
    'Anrich Nortje',
    'Khaleel Ahmed',
    'Mukesh Kumar',
    'Ishant Sharma',
    'Prithvi Shaw',
    'Lalit Yadav',
    'Kumar Kushagra',
    'Rasikh Salam',
    'Harry Brook',
    'Karun Nair',
  ],
  PBKS: [
    'Arshdeep Singh',
    'Sam Curran',
    'Shashank Singh',
    'Prabhsimran Singh',
    'Ashutosh Sharma',
    'Jitesh Sharma',
    'Liam Livingstone',
    'Kagiso Rabada',
    'Harshal Patel',
    'Harpreet Brar',
    'Jonny Bairstow',
    'Nathan Ellis',
    'Atharva Taide',
    'Rahul Chahar',
    'Gurnoor Singh Brar',
    'Prashant Veer',
    'Matthew Short',
  ],
  GT: [
    'Shubman Gill',
    'Rashid Khan',
    'Sai Sudharsan',
    'Rahul Tewatia',
    'David Miller',
    'Mohammed Shami',
    'Mohit Sharma',
    'R Sai Kishore',
    'Shahrukh Khan',
    'Abhinav Manohar',
    'Azmatullah Omarzai',
    'Spencer Johnson',
    'Umesh Yadav',
    'Vijay Shankar',
    'Darshan Nalkande',
    'Manav Suthar',
    'Noor Ahmad',
    'Kartik Tyagi',
    'Sushant Mishra',
  ],
  LSG: [
    'KL Rahul',
    'Nicholas Pooran',
    'Ravi Bishnoi',
    'Mayank Yadav',
    'Ayush Badoni',
    'Marcus Stoinis',
    'Quinton de Kock',
    'Krunal Pandya',
    'Mohsin Khan',
    'Yash Thakur',
    'Devdutt Padikkal',
    'Deepak Hooda',
    'Arshad Khan',
    'Arshin Kulkarni',
    'Manimaran Siddharth',
    'Yudhvir Singh',
    'Kyle Jamieson',
    'Mark Wood',
    'Matt Henry',
  ],
};

/** Pre-selected authentic 4-player retentions per franchise (editable by user before auction). */
export const DEFAULT_2024_RETENTIONS: Record<TeamCode, string[]> = {
  RCB: ['Virat Kohli', 'Rajat Patidar', 'Yash Dayal', 'Mohammed Siraj'],
  CSK: ['Ruturaj Gaikwad', 'Ravindra Jadeja', 'Shivam Dube', 'Matheesha Pathirana'],
  MI: ['Jasprit Bumrah', 'Suryakumar Yadav', 'Hardik Pandya', 'Rohit Sharma'],
  KKR: ['Rinku Singh', 'Sunil Narine', 'Andre Russell', 'Varun Chakravarthy'],
  SRH: ['Heinrich Klaasen', 'Pat Cummins', 'Abhishek Sharma', 'Travis Head'],
  RR: ['Sanju Samson', 'Yashasvi Jaiswal', 'Riyan Parag', 'Dhruv Jurel'],
  DC: ['Axar Patel', 'Kuldeep Yadav', 'Tristan Stubbs', 'Abishek Porel'],
  PBKS: ['Arshdeep Singh', 'Shashank Singh', 'Prabhsimran Singh', 'Sam Curran'],
  GT: ['Rashid Khan', 'Shubman Gill', 'Sai Sudharsan', 'Rahul Tewatia'],
  LSG: ['Nicholas Pooran', 'Ravi Bishnoi', 'Mayank Yadav', 'Ayush Badoni'],
};

const PLAYER_TO_2024_TEAM = new Map<string, TeamCode>();
for (const [code, list] of Object.entries(IPL_2024_SQUADS) as [TeamCode, string[]][]) {
  for (const name of list) {
    if (!PLAYER_TO_2024_TEAM.has(name)) {
      PLAYER_TO_2024_TEAM.set(name, code);
    }
  }
}

export function getOriginal2024TeamCode(playerName: string): TeamCode | null {
  return PLAYER_TO_2024_TEAM.get(playerName) ?? null;
}

export function buildDefaultRetentionIds(players: Player[]): Record<TeamCode, string[]> {
  const byName = new Map(players.map((p) => [p.name, p.id]));
  const map = {} as Record<TeamCode, string[]>;
  for (const code of Object.keys(DEFAULT_2024_RETENTIONS) as TeamCode[]) {
    const picked = DEFAULT_2024_RETENTIONS[code]
      .map((name) => byName.get(name))
      .filter((id): id is string => Boolean(id))
      .slice(0, 4);
    map[code] = picked;
  }
  return map;
}
