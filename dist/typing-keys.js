(function () {
  const han = /^\p{Script=Han}$/u;
  const letters = /^[a-z]+$/;

  function forText(text) {
    // pinyin-pro 3.29.5's spaced mode preserves the original Unicode code points.
    const syllables = window.pinyinPro?.pinyin(text, {
      type: 'array', toneType: 'none', nonZh: 'spaced', v: true
    }) ?? [];

    return Array.from(text, (character, index) => {
      const syllable = syllables[index] ?? '';
      return han.test(character) && letters.test(syllable) ? syllable : '';
    });
  }

  window.MujianTypingKeys = { forText };
}());
