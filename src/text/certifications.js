// Wording of the signature pages on the printed report. All of it is here so it is easy to change.
//
// STATUS: DRAFT. Needs review by a Veterans Service Officer before release.
// When it is approved, set DRAFT to false; that removes the on-screen reminder.
export const DRAFT = true;

// hours: the "entered later" setting. helpers: names, when a helper's entries are in the report.
export const veteranCertification = ({ hours, helpers }) => [
  helpers.length
    ? `I certify that the entries in this symptom log are about my own symptoms and are true and correct to the best of my knowledge and belief. I recorded them myself, except those marked H, which were entered on my behalf by ${helpers.join(' and ')} and which I reviewed and confirmed.`
    : 'I certify that the entries in this symptom log were recorded by me about my own symptoms and are true and correct to the best of my knowledge and belief.',
  `Entries marked L were recorded more than ${hours} hours after the episode. Entries marked E were corrected after entry, and the earlier versions are on file.`,
];

export const helperCertification = ({ name, total }) => [
  `I, ${name}, entered ${total} of the entries in this report on the veteran's behalf. They are marked H.`,
  'I certify that those entries reflect what I personally observed, or what the veteran told me at the time, and that they are true and correct to the best of my knowledge and belief. I make no statement about entries I did not enter.',
];

export const COPIES = 'Initial each page at the bottom right. Suggested copies: one for the examiner, one for your own file, one for your VSO or representative.';
