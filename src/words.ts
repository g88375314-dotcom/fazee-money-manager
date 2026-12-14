// Replaces the user's own words with words the offline reader knows.
export function translate(text: string, words: { word: string; meaning: string }[]) {
  return words.reduce((t, w) => t.replace(new RegExp(`(?<![\\p{L}])${w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'giu'),
    () => w.meaning), text);
}
