export const TEAM_ROSTERS = {
  India: {
    code: 'IND',
    batters: [
      'Y. Jaiswal',
      'S. Gill',
      'S. Yadav',
      'T. Varma',
      'S. Samson',
      'H. Pandya',
      'R. Singh',
      'A. Patel',
      'W. Sundar',
      'A. Singh',
      'J. Bumrah',
    ],
    bowlers: [
      'J. Bumrah',
      'A. Singh',
      'H. Pandya',
      'A. Patel',
      'V. Chakravarthy',
    ],
  },
  'New Zealand': {
    code: 'NZ',
    batters: [
      'F. Allen',
      'D. Conway',
      'R. Ravindra',
      'D. Mitchell',
      'G. Phillips',
      'M. Chapman',
      'M. Bracewell',
      'M. Santner',
      'M. Henry',
      'L. Ferguson',
      'T. Boult',
    ],
    bowlers: [
      'T. Boult',
      'M. Henry',
      'L. Ferguson',
      'M. Santner',
      'R. Ravindra',
    ],
  },
};

export function getRosterForTeam(teamName) {
  return (
    TEAM_ROSTERS[teamName] || {
      code: teamName.slice(0, 3).toUpperCase(),
      batters: [
        `${teamName} Opener 1`,
        `${teamName} Opener 2`,
        `${teamName} No. 3`,
        `${teamName} No. 4`,
        `${teamName} No. 5`,
        `${teamName} No. 6`,
        `${teamName} No. 7`,
        `${teamName} No. 8`,
        `${teamName} No. 9`,
        `${teamName} No. 10`,
        `${teamName} No. 11`,
      ],
      bowlers: [
        `${teamName} Pacer 1`,
        `${teamName} Pacer 2`,
        `${teamName} Spinner 1`,
        `${teamName} All-Rounder`,
        `${teamName} Death Bowler`,
      ],
    }
  );
}
