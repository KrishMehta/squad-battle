// Mono offsets, lengths and 25 Hz level envelopes for facial motion.
// The short silences between takes cover MP3 decoder padding.
export const seconds = 40.124;
export const voices = {
  landing: [0.120, 2.585, '0047lttdhipqlgbcc0hyxyzs39940003szxyushwwvodvvnwvqnol7dc874000000'],
  cadet: [2.825, 2.348, '00fquzqpo72jsguzr824400000fui8uzupc6syyyrnvsqnnkga103000000'],
  relief: [5.293, 2.770, '009mzzzqyzurjksme9hgngirj123hrula007522eqqmgfjmkfffimj7356641000000000'],
  well: [8.183, 5.425, '003j80xqzzn45kuvqqecdtrmecbfa699000000000000qyc2pm5kzxo70gkmionopvxnjd0cc8400003uzynzr4oxzsbrpvsqimc0lzzvqolkntnnqkfprommlpoojdbed400000'],
  captain: [13.728, 4.097, '03fjd79grzzosussmj606os900fh555kptoi89b9257pnheb7643000000000047qth1eoluyzzzzvvtuqljjkg8gsrldc934200000'],
  dispatch: [17.945, 3.405, '00fs31zzm100xzzyyoirprj7n80ilhdbcii2000000aadzxqso9cdlsttusutbjokhfb6ea9qia860gce00000'],
  captainAlarm: [21.470, 3.294, '008e7ikmn403300000000000000000000038dcjfxzyt59ajtzzc45ckgd8gmj66szk021ghkhf75000000'],
  captainChart: [24.884, 3.033, '0379b83uzzuha0000000000000000000000005lwg00ayztrefwt708hkmzxmeb0002000000000'],
  captainSearch: [28.037, 2.510, '02ntsxnvzxgnd0byszzq960000000000evtx809dlp8dotvprtssoic65a40000'],
  daleAlarm: [30.667, 3.278, '067ml8kzsi0053000000000000000000004ei9cakrbbiihjvzzzkd4iym87bbb759hg00488574500000'],
  daleChart: [34.065, 3.360, '0079a5gyzr60000000000000000000000002cowa0004klgd95544000025kzzg003eepzzske1007400000'],
  daleSearch: [37.545, 2.459, '0awohekjhcfha006yjjea742000000000drks800a88tzbljhseezzrc334000']
} as const;
export type Voice = keyof typeof voices;

export function articulation(voice: Voice, age: number) {
  const levels = voices[voice][2];
  const sample = Math.floor(age * 25);
  return sample < 0 || sample >= levels.length ? 0 : parseInt(levels[sample], 36) / 35;
}
