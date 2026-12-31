// SPDX-License-Identifier: AGPL-3.0-or-later

// Checked offline boards. Letters denote regions, capitals mark cats.
// Every board must pass both independent checks in the reserve test.
pub(super) const BANK: [[&str; 12]; 9] = [
    [
        "aAbbabbBCbbbddDb",
        "aaBcAaacddcCdDdd",
        "aAbbccbBDccbccCb",
        "aaAaBaacddcCdDcc",
        "aAabaabBCabbcaDb",
        "aaBbAabbaccDaCcc",
        "aAaaaaaBCccdccDd",
        "aaAbCaabaaaBdDbb",
        "abBbAabbaacCaDcc",
        "aBbbaaaCAaacaaDc",
        "aAbbaabBCaaaccDa",
        "aBbbaaaCAaaaaaDd",
    ],
    [
        "aBbbcabbcCabDdcAadddaddEd",
        "aaAabCaaabcccBbdDcbbddddE",
        "aaabBaAbbbcccDbEccddccCcc",
        "aaAabaaaaBcCaaaccdDaEcccc",
        "AaabbaaCbbaabbBdDbbbddeEb",
        "aaaAabCaaabddaEbdDeeBdeee",
        "aaAabaaabBcDabbcceEbCceeb",
        "abbBbaAcbbccccDEcccdccCcc",
        "AaaaaabBbbccccDeCeeeeeeEe",
        "aaBccAacccaaccDcCccdcceEd",
        "aAaaaaabbBccDbbCccbbeeeEe",
        "aBccdaacCdAaeedaaeeDaaEee",
    ],
    [
        "aabBbbAabbbbccDdeeccccEecCcceecccccF",
        "aabBbcaAaadceeffDceeFfccEeeccccccccC",
        "aaBaacdaaaAcDdacccddcCccddcccEdFfcce",
        "aBaaaaaaaaCcdaAeeeDdeeeeeeeeeEeffFee",
        "aaAbbbcadbBeCddbeecddeeEdddDeefFdddd",
        "aaaaAabbCcaaBbbbaadddbbEdDdbbbddfFbb",
        "aabbbCAaabbdaaBbbdbbbbDdeEbfddbbbFdd",
        "aaaabCaaAbbbdabbBbDabbbbeeeEbbfFeeee",
        "aaaBccDaabccaaAacceeeaCfeEeaffeeeeeF",
        "abbbcCabbBbbaAbbddeeeeDdeeEeedFeeeee",
        "aaaAaabcaaaDbCbbeebbbeEeBbffeeffFeee",
        "aaAaaaBaaaaabbaaCcbDaeeebeeEeeeeeefF",
    ],
    [
        "aaAabbbaaaabCcaaaBbdefffbddEFggbbddgggbDddgGbbbdd",
        "aaabcCdAaabcddaeEbdddeeebBddeeebddDeFfbdddfffGddd",
        "aabbBbbCaaabddaaAddddaeeeeDfaeeEeffaGgefffaeeeefF",
        "aBaaaacaaaAcccdddddeCddddDeedfFdeeedgeeeEeGggeeee",
        "aaBbcccaaaaCccaaadccEFaddcceaadddGgaAdddggdddDddg",
        "aaaAbbbcaabbBbcCcbdbbccccdbEccDddeeccddFeeGffffff",
        "aaaaBbbCaaabbdcaaabDdeaaAbbdeEfffffegggggFegGgggg",
        "aabbBbbaaCcbbbaacccbDAaacceeaaaacEeaafGgeeaFfffee",
        "aaaaaaAbcccCdabbBccddeebfdDdeGffdddeefFdddEefffdd",
        "abbbbbCaaDdbbcaaaeeBbAaeeeebaaeeEeeaFggeeeaagGeee",
        "aabcCccaBbccccaadccEcaaDeeeeAffffeefffFgggfffgggG",
        "aaaBbccaAaccccaaacCccaaDcccceddccFgEdddgggeedddgG",
    ],
    [
        "aaabBcccAcccccccaccccccDcCefgcchceeFghhheeeegGhheeEeehhheeeeehHh",
        "AbbbcdddbbbbceDebBbbceeebbfCceeebbffceeEfffffFfeffGffffeggghHfff",
        "aaaaaaAabccCaaaabBdddaaaddddEeeaddDdeeefdddeeFffdddefffGHddeeffg",
        "aBbcccccaabcccCcabbdDcccabEddcccaeeefGccAaaaffccaaaaffcFaahHffff",
        "AabbbbbbaaaccdBeaFcccdbeaacccdeEgggCddddggggdDddggGgddddggghHddd",
        "AaaaabbbaaaaabbCaDdddbbbaaddeBbbdddEebbfdeeeebFfeeGeebffggggHhff",
        "AabbbbbbaaaccbBbaDcccbbbaaccCccbeeEccfbbeecccfbFeegGffffeehhhHff",
        "aaaAaabbaaaaaCbbDaaaacbbeeeefbBgeEfffgggehffffgGhhffFfffhhHfffff",
        "aaaBaacdefaaaaCdeFaaaaddeeeaAdddeeeedddDeeEeeedgeheegGggHheegggg",
        "abbbbbCcaaAbbbccDaabbbbeffbbbbbEffbbBgbgfFfgggggfffggGggffhHgggg",
        "aaaaabBbaaAaabbbaaaabbbCaaaDdbbbeFaedgbbefaeGgbbEeaeehbbeeeeeHbb",
        "AabbbbbcdebbbBbcdEbbbcccddddddCcdddDddccfffddddGfffdHgggffFfffff",
    ],
    [
        "aaAaabbbbaaaaabBbbaCaaabbbbaaaDdbbbbEaaddddbbedddffffGddfffFfffddffhffIiddffHfffi",
        "AbbccccccbbbdccCccbbbdEdcccbBbdddcccbbbbdDccfbbgGddfffbbhddfffIbbHddfffibbdddddFf",
        "aaaAaabbbaaaaaBbbbcdDaabeeeccaabbEffcCaabbgffccaaHagffccaaaagfFIccgggggfccccccgGf",
        "aaaabbcDdaAabbbccdeaabBbccdeeEbbbcccFeeeecccceegggcCccegggghhcIgggggHcccgggGgcccc",
        "aaaabbbCbdAabbbbbbddabbbbbBddaebFffbDdaeeeffbeeeEeffgbhhheeeGgbiiHiieigbiiiiIiigb",
        "aaaaaaBccddAddccccddddddcCcEdddffcccedddFfcgcdDdddggggddgggghhIgdgGgghhhgggggHhhh",
        "aBaaaccccaaaAaacccaaaaaacDcaeeaaCcffGgeeeccfhggeeecFfhhgheEcchhhgHhhhhhhhhhhhhiiI",
        "aaaaBbbbcaaabbbbCcaaaAabaacDddaaaaeedddaaeeeFdddaaEgeedHdddggggdhddggGggdiIgggggg",
        "aaaAabbbbaaaabbbBbaaaaCcdbbEccccddbbfccccDdbbfFccccdbbfccccddgGcchgggIggccHgggggg",
        "AbbbbbbbbaaabbbbbCddddBbebbdffdgbEeedffFgbeegdDdfggeegddddgggGgddhhhIgggddHgggggg",
        "AaaaabbbbaaCacbbbbdccccEbbbddddbbbBfdDdddbfffddddGggffddhdggIffddhdhgffFddhHhffff",
        "aBacdddddaaaccDdedaaaCcedeeAaeeeedeeaffeEeeeeaffeeeGggaffeeeehIafFfffehhffffffhHh",
    ],
    [
        "aaaabccDccaaaAbcccccaaabbecccCbbbbFeecccBggeeeecccggggeEhhccggGhehhhccgghhehHiccjgghehhiIcjJhhhhiiii",
        "AbbbbbccccabbdcccEccbbdDffcccgbbbdfffcCgbBbbfggcggbbhffFggggbbHffgggiibbjjfgGgiibbjjJgiiiibbjjiiiiiI",
        "aabbbbbcDdAbbbbbbcccbbeBbbffccbeeebbgFcceeehbbgccCeeHhhbgccceehhhIggcceEghhgggggeeggggGgggeeegJggggg",
        "aaAbbbbcccaaabbcBcccaDaaaccccceeeccccCcceeecEccccfeeeeeeeeFfgeehhHheefgggGghhhffiiggghhhhJIiggghhhhh",
        "aaaAbbbbbcadabbBbbbcedbbbbbCbcedDbbbccccEdbbbbbffceddbGbffcceHggggffiieggggffffIeggfffFffffffffffjJf",
        "aaaBccccccaaaaaaaCddaaAaeeaaddaaaaaeeaDdfgggeEeeeeFfggeeeeeeffggGeeehhiiggghhhhJgIgghhhhhhggggggHhhh",
        "AaaabcccccaaDabccccceaabbbbCfcebaBbbbbfcebbbbgbbfFebbbGgbbbfeEgggghhhheeeggIhhhhejjjjjjjHjjjjjjjJjjj",
        "aaaAbbbbbbaCaaabbbbbaaadeeeeBbddDdeeeefbdghffEfffbdghhfffFffdghhHiiiffdghhhiIiifGghhhiiiifgggggiiiiJ",
        "aaabbBbbbcaaDbbbccccaadddccccEaAacccccccafaghhChhcafaghhhhHcfffgGhhhhcIffgggccccfffgggjJjcfffFjjjjjc",
        "aabbbbbbbBaaAbaabbbbaaaaacbbDbaaaeCcfbbbagaeecFffbGgaaecfhhbggeEecfhibggeeeHhhibgjhhhhhIihgJhhhhhhhh",
        "abbbCcbbbbaaBbbbbbbbaabbbbbbbDaAaabeeefghaaeeeeIfgHaaeeefffgaaaEeffffgaaaaeFggfgeaaaeeggGgeeeeeeJjgg",
        "aaBbbbcccdaabbbCcccdaAaabbcccdaaaabbdcDdaaaEfdddddaafffffGggaaafFfffggHaafffffffhhhhhhIfffhhhhiiiiiJ",
    ],
    [
        "aabbcccccdEbAbbccccdddbbbbbCdddddbbBfbbdddddbgfffdDddhhGgfffddddhhfgfFffddihhfgffffdIihhfgffffhhhHhfgffJjjhhhhfffjjjjhKhh",
        "abbbBbbbbbbaAabbbbbbbbcabbbbbDdeeCabbbfbggeeaabfbfffGeeaaffffffeeEhahfffFffiihahHhfffiiihhhhhJfiiiihhhhhffiiIihhKhhiiiiii",
        "AbbbbbbccccbbbBbbbbcccbddbbEfccccbbDbbbfccccgbbbbfffffCggghfffFfffggghIiffjjjgghhhifkJkkgGgghhkkkkkgggghhHkkkkgggghhkkkKk",
        "aaaaaaaaBbcAaaaaadddbcaadDddddddcadddddCcccceeddFdcccccdEddggcccccdddggGggcccdhHghgggiichhhhhhgjiiIhhhggggJiiihhhggggjiKi",
        "abbbbbcCdddaaaBabcddddaAaaaccddddaaaeacffdDdEaaeafffdddeeeeeeffFddeegghIiffffhhGhhhhffffhhhhHhhffffhhhhhhhjffJhhhhhhKjjjj",
        "abbccdDeeeeabBccdffeeeaaacCdfeeeeaaaaadfeeeEaaaaadfFggeAahaadgggggaahaadggGggaahHhhhggggaahhhIhggggaJhhhhjggggjjjjjjjggKg",
        "aaaaaaAaaaaBcaaddaaaaabcCdddaeeeefcfdDdaeeggfffddddeeEgfffFfffeeegfffffHeeeegffffhhhhIggjJhhhhiiiggjhhgggggggGjhgggggKggg",
        "aAaabccccccabbbBccccccabbbccCcdddbbbbbccddEdbbbbdDdddddFbbdddddddgfffddddHgggfffIhhhhgggfffhhgggGggffJjggggggkfffjgggggkK",
        "aabBbccccccaabbccccDecaAaacceeeeeaaaaccCeeeeaaaccceeeEeffFcccceeeeGffcccceeeeggfhhIheejjgggkhhheeeJggkkHhkkjjjkkkkkkkKkkk",
        "aaBccccddddaaaccccDccdaaaaCccccceaaaaacccccEfaaAaaaggghfaaaagggIihfajaagGggghfJjaaggggghfjjffggggHhFffffggggghfffffKggggh",
        "aaaaabbCdddeAfffbbddddeeeffbbddDdeeeffBbbdbdeeeFffbbbbgEeehhbbggggeiehhhGggggeiIhhhgjgggehhhHhhjgjjhhhhhhjjjjKhhhhhhhjJjj",
        "aaabCbbbbbbaAbbbbbbddbaeeeeeBbdddaeeeefffdDgeeEeeffffggeeeehffffgGeeeHhfffffgeeeehFffiffhhhhhhhIiffJiiiiiiiiiijjiiiiiiKii",
    ],
    [
        "aabbbbBcccccaabbbbccCcccaabdDbbcccccaaAddbccceccaaadbbcccEfcaGhhhbiccfffjhhhhbiiiffFJjhhhhhhifffhjhkhHiiiiiihhhKkkiiiiiihhhikiiIiiiihhhiiiiiilLi",
        "AbbcdddeefffbbbcdddeeefFbbbcdddDeeefbbbcCdddeeeebbbcdddeeEeebBbcdddeeeeebbbbbbggeeHebbbIjkgggehhbbljjKgggghhblljjjjjGjjjblljjjJjjjjjbbLllllllljj",
        "abaaaaaCccccabBaaaccccccaaaaaAaadccceeaaaaaadDffEeaaaaaadfffeeggggggffFfgHgggggiiiiigggggggjIjjikkkkGjjjjjjjkkkkkjJjjjjjkkkkkjjjjjjLkkkKkkkjjjjj",
        "AbbbbbbbccccbbbbbbbbbddCeffffBffdddgefhhfffdDddgefhhhfFddgggeEhhfffffgggehhHifiiiiggehiiifiiiGgjekiiIiiiiigjekKiiilljjjjkkiiiillllJjkkiiillLlllj",
        "aaabbccccCccaabbbDccccceaaabbbcccceEaaBbeeeeeeeeabbbfeefeeFeaaaGfffffffeaagggghIhffeAajjjhhhhhhhaakjjhHhhhhhaKkjjjhhhhhhaakjJjjhhhhhkkkjjjjlLhhh",
        "abccccCdddddabccBccdddddabbbbbcddddEaaafdddDggggaafFdddgggggaaffdddhhGggaaAfdddhggghaaafdddhHhhhaIaajjjhhhhhkkkajhhhhhLlkkkajJhhhhllKkaajhhhhhll",
        "aBaaaaaaccddaaaaaaadCdddeaeaaAddddddeeeeeffddDggeeeeefFfdggheeeeeffgggGhEeeeifhhgghheeeJiihhhhhhekkiilhhhhhHkkkiIlllllhhkkKkkkkklhhhkkkkkkkLlhhh",
        "aabbbbbbbbCcAabbdddddbbcadEddbbbbbbcddddddddBbccdddddbbbbbcFddddDghhhiiigdddgggghIiigggggggHhiiigJjggghhhhiigggggGkkhkiigllLkkkkhkiigllkkkKkkkkk",
        "aabbbbcdddDdaaabbbcCddddEaabbbfccdddaaAbbbfffdffaabbBbfffffgaabbbbfffffGhhhhhFfffffgihhHhhfffffgiIhhhhjjjjffhhhhhjjjJjjfhhhhhjKjjjjjhhkkkkkkjLjj",
        "aaaaBbccccddaabbbccccddEaaaaaccCccddaaAaacccccddaaaaafFcddddgaahhfcccDddgaaHhhcciiddggghhhccIiddgGhhhhcccidjggggggiiiiJjKgggggjjjjjjkkkggLjjjjjj",
        "abbccccdDcccAbbccccdccccbbbcceCccccfbbbBcecccccfbbbeeEecgccfhhbbeeeggGgfhhHbeeggggffhhbbeeggggFfhhhheegIffffhJkkkkkfffflkkkkkkkffffLkkkkKkkfffff",
        "aaaaaabbccCcdaaaaabbBcccdaaAaabbecccdaaaafbgeEccdddddfGgeeeedDfffffgeeeedhhhhFfeeeeedhhffffIeeeeJhhhffiiiiiihhHhhhhhhhhhhhhhKkkkkhhhhhhhkkkkkkkL",
    ],
];

use super::puzzle::{MIN, Puzzle};

fn decode(size: usize, code: &str) -> Puzzle {
    Puzzle {
        size,
        regions: code
            .bytes()
            .map(|b| (b.to_ascii_lowercase() - b'a') as usize)
            .collect(),
        solution: code
            .bytes()
            .enumerate()
            .filter_map(|(i, b)| b.is_ascii_uppercase().then_some(i))
            .collect(),
    }
}

pub(super) fn pick(size: usize, seed: u32, recent: &[String]) -> Puzzle {
    let bank = &BANK[size - MIN];
    let rank = |code: &str| {
        recent
            .iter()
            .position(|old| old == code)
            .map_or(0, |i| recent.len() - i)
    };
    let offset = seed as usize % bank.len();
    let mut best = bank[offset];
    for i in 1..bank.len() {
        let code = bank[(offset + i) % bank.len()];
        if rank(code) < rank(best) {
            best = code;
        }
    }
    decode(size, best)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_reserves_are_distinct_unambiguous_and_explainable() {
        for (i, bank) in BANK.iter().enumerate() {
            for (j, code) in bank.iter().enumerate() {
                let puzzle = decode(i + MIN, code);
                assert!(puzzle.verified(), "size={} index={j}", i + MIN);
                assert!(!bank[..j].contains(code));
            }
        }
    }
}
