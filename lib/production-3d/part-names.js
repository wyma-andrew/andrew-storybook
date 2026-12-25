const GATHERED = /\b((?:pile|heap|cluster|clump|group|row|line|patch|tangle|mass|scatter(?:ing)?|pair|web|network|curtain)s?) of /i;
const PLACE = /\s+(?:above|across|against|along|amid|amidst|among|amongst|around|at|atop|before|behind|below|beneath|beside|between|beyond|by|from|in|inside|near|next|of|on|outside|over|reaching|toward|towards|through|to|under)\b.*$/i;
const COMPANION = /\s+(?:and|with|for)\b.*$/i;
const SIDE = /(?:[\s-]+(?:left|right|front|rear|back|centre|center|middle|upper|lower|near|far|foreground|background|north|south|east|west|one|two|three|[a-z]|\d+))+\s*$/i;

/** The object a name describes, without where it stands: "Boulder behind roots" is a boulder. */
export const withoutPlace = name => name.replace(GATHERED, '$1 ').replace(PLACE, '').trim();

export const subjectOf = name => withoutPlace(name).replace(COMPANION, '').trim();

/** The subject up to its last noun, so "Pale stone, left verge" ends in "stone". */
export const nounPhrase = name => subjectOf(name).split(/[,;:(]|\s[-–—]\s/)[0].trim().replace(SIDE, '');
