// Curated review vocabulary. These are literal terms, never executable regex.
// Keep ambiguous everyday words out of this list (lon/cac/cu/cho/deo/di,
// Dell, LOL, BS, ass, Dick, cock, óc chó, vợ chồng, etc.).
// Reference catalogs reviewed for coverage and ambiguity, not imported at runtime:
// https://github.com/blue-eyes-vn/vietnamese-offensive-words
// https://github.com/words/profanities
export const REVIEW_VI_ABBREVIATIONS = [
  'dm', 'dmm', 'dmmm', 'dcm', 'dkm', 'dcmm', 'dkmm', 'cdm', 'cdmm',
  'ccmm', 'cmm', 'clm', 'clmm', 'clgt', 'dcmn', 'dkmn', 'dcml',
  'vcl', 'vcc', 'vkl', 'vl', 'vclz', 'vloz', 'vklz', 'vclol',
  'dume', 'duma', 'dit', 'ditme', 'ditma', 'ditmemay', 'ditconme',
  'djt', 'djtme', 'djtma', 'vailon', 'vailoz', 'vailz', 'vailol',
  'loz', 'lozz', 'lz', 'l0n', 'cak', 'cack', 'kac', 'kak', 'c4c', 'c4k',
] as const;

export const REVIEW_VI_PHRASES = [
  'dit me', 'dit ma', 'dit cu', 'dit ba', 'dit nhau', 'dit con me',
  'dit me may', 'dit cu may', 'du me', 'du ma', 'du con me',
  'du me may', 'du ma may', 'du cha may',
  'con cac', 'cai lon', 'thang lon', 'ham lon', 'mat lon',
  'vai lon', 'vai loz', 'vai lz', 'vai buoi', 'vai cac',
  'dau buoi', 'dau cac', 'cu cac', 'cuc cut', 'an cut', 'an cac',
  'bu cu', 'bu cac', 'liem lon', 'liem cac',
  'con di', 'di diem', 'di thoa', 'con pho',
  'thang cho', 'do cho', 'cho de', 'cho chet', 'cho ma',
  'do ngu', 'ngu hoc', 'ngu nhu cho', 'ngu nhu bo',
  'suc sinh', 'suc vat', 'me kiep', 'tien su may', 'to su may',
] as const;

export const REVIEW_EN_PROFANITY = [
  'fuck', 'fucks', 'fucked', 'fucker', 'fuckers', 'fucking', 'fuckin',
  'fuckoff', 'fuckface', 'fuckhead', 'fuckwit', 'fuckup',
  'motherfuck', 'motherfucker', 'motherfuckers', 'motherfucking',
  'muthafucka', 'muthafucker', 'mofo', 'fck', 'fuk', 'fukk', 'fcuk', 'fukc',
  'shit', 'shits', 'shitty', 'bullshit', 'bullshitting', 'horseshit',
  'shithead', 'shitface', 'shitshow', 'dipshit', 'dumbshit', 'batshit',
  'bitch', 'bitches', 'bitching', 'bitchy', 'biatch', 'beyotch',
  'asshole', 'assholes', 'arsehole', 'arseholes', 'dumbass', 'jackass',
  'dickhead', 'dickheads', 'dickface', 'cockhead', 'cocksucker',
  'cunt', 'cunts', 'twat', 'wanker', 'wankers', 'tosser',
  'piss', 'pissed', 'pissing', 'pisshead', 'piss off',
  'bastard', 'bastards', 'son of a bitch', 'suck my dick', 'suck my cock',
  'wtf', 'stfu', 'gtfo', 'omfg', 'lmfao', 'lmfaoo', 'smd',
] as const;

export const REVIEW_VI_ACCENTED = ['địt', 'đụ', 'lồn', 'cặc', 'buồi', 'đéo', 'đĩ', 'cứt', 'đít', 'dái', 'phò'] as const;
