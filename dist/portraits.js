(() => {
  "use strict";

  const SIZE = 96;
  const CACHE_LIMIT = 192;
  const BACKGROUNDS = [
    ["#3f655d", "#75968b"], ["#4c647b", "#7d9dad"],
    ["#6b516c", "#ac8496"], ["#835c49", "#b88d71"],
    ["#535c47", "#9a976d"], ["#444d6c", "#7c82a4"],
    ["#76464e", "#b97978"], ["#405a73", "#7891a4"],
  ];
  const COMPLEXIONS = [
    ["#f0bf96", "#cf8c6c", "#a96252"], ["#d99771", "#b67554", "#854b41"],
    ["#a96c4b", "#87513c", "#5b3735"], ["#754838", "#58342d", "#462929"],
    ["#e8a78f", "#c4806d", "#905649"], ["#edceaa", "#c59778", "#a16859"],
  ];
  const HAIR = [
    ["#232329", "#47424a"], ["#513933", "#785249"], ["#3b2927", "#68433d"],
    ["#755546", "#9e7659"], ["#4c3735", "#845653"], ["#323d47", "#596273"],
    ["#6b6b68", "#9a958c"],
  ];
  const COATS = [
    ["#26394d", "#577185", "#d8c99f"], ["#355448", "#668274", "#d0c0a5"],
    ["#4b434f", "#7c687c", "#d1b9a8"], ["#614743", "#a17261", "#ede1c2"],
    ["#383c51", "#606e8f", "#b7c7cd"], ["#515342", "#828264", "#e2cd9c"],
  ];
  const cache = new Map();
  let canvas;
  let context;

  function randomFromName(name) {
    let state = 2166136261;
    for (const character of name) {
      state = Math.imul(state ^ character.codePointAt(0), 16777619);
    }
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let result = Math.imul(state ^ (state >>> 15), state | 1);
      result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
      return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fillPath(color, draw) {
    context.beginPath();
    draw(context);
    context.closePath();
    context.fillStyle = color;
    context.fill();
  }

  function oval(color, x, y, rx, ry) {
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
  }

  function stroke(color, width, draw) {
    context.beginPath();
    draw(context);
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();
  }

  function coat(base, fold, collar, skin, shade, style) {
    fillPath(base, (p) => {
      p.moveTo(9, 98);
      p.bezierCurveTo(12, 84, 23, 76, 39, 73);
      p.lineTo(57, 73);
      p.bezierCurveTo(73, 76, 84, 84, 87, 98);
    });
    fillPath(fold, (p) => {
      p.moveTo(49, 78);
      p.bezierCurveTo(66, 73, 86, 84, 88, 98);
      p.lineTo(58, 98);
    });
    fillPath(shade, (p) => {
      p.moveTo(40, 63);
      p.lineTo(56, 63);
      p.lineTo(57, 75);
      p.quadraticCurveTo(48, 85, 39, 75);
    });
    fillPath(skin, (p) => {
      p.moveTo(47, 64);
      p.lineTo(55, 64);
      p.lineTo(56, 75);
      p.quadraticCurveTo(53, 79, 47, 80);
    });
    if (style === 0) {
      stroke(collar, 3.6, (p) => {
        p.moveTo(38, 75);
        p.quadraticCurveTo(48, 86, 58, 75);
      });
    } else {
      fillPath(collar, (p) => {
        p.moveTo(36, 75);
        p.lineTo(43, 79);
        p.lineTo(48, 86);
        p.lineTo(39, 84);
        p.lineTo(32, 78);
      });
      fillPath(collar, (p) => {
        p.moveTo(60, 75);
        p.lineTo(53, 79);
        p.lineTo(48, 86);
        p.lineTo(57, 84);
        p.lineTo(64, 78);
      });
      if (style === 2) stroke(collar, 1.5, (p) => { p.moveTo(48, 88); p.lineTo(48, 96); });
    }
  }

  function hairOutline(color, style) {
    const long = style === 2;
    fillPath(color, (p) => {
      p.moveTo(26, long ? 73 : 54);
      p.bezierCurveTo(21, long ? 58 : 45, 22, 30, 28, 21);
      p.bezierCurveTo(33, 9, 65, 9, 72, 23);
      p.bezierCurveTo(77, 34, 76, long ? 57 : 49, long ? 75 : 70, long ? 73 : 60);
      p.quadraticCurveTo(48, long ? 79 : 68, 26, long ? 73 : 54);
    });
  }

  function fringe(color, highlight, style) {
    if (style === 3) {
      fillPath(color, (p) => {
        p.moveTo(24, 35);
        p.quadraticCurveTo(24, 16, 44, 16);
        p.quadraticCurveTo(68, 13, 73, 29);
        p.quadraticCurveTo(57, 33, 47, 26);
        p.quadraticCurveTo(34, 29, 26, 42);
      });
      stroke(highlight, 2, (p) => { p.moveTo(30, 26); p.quadraticCurveTo(42, 17, 61, 21); });
      return;
    }
    fillPath(color, (p) => {
      p.moveTo(25, 45);
      p.bezierCurveTo(20, 18, 33, 12, 47, 13);
      p.bezierCurveTo(64, 10, 77, 20, 71, 46);
      p.quadraticCurveTo(68, 42, 66, 33);
      if (style === 1) {
        p.quadraticCurveTo(60, 40, 48, 34);
        p.quadraticCurveTo(40, 40, 28, 36);
      } else if (style === 2) {
        p.quadraticCurveTo(58, 29, 47, 24);
        p.quadraticCurveTo(42, 33, 29, 37);
      } else {
        p.quadraticCurveTo(53, 43, 43, 30);
        p.quadraticCurveTo(37, 37, 27, 42);
      }
    });
    stroke(highlight, 2.5, (p) => {
      p.moveTo(28, 30);
      p.quadraticCurveTo(31, 21, 41, 19);
      p.quadraticCurveTo(50, 16, 61, 21);
    });
  }

  function face(skin, shade, line, width, features) {
    oval(shade, 48 - width, 48, 5, 6);
    oval(shade, 48 + width, 48, 5, 6);
    fillPath(skin, (p) => {
      p.moveTo(48, 20);
      p.bezierCurveTo(66, 20, 48 + width + 2, 34, 48 + width, 49);
      p.bezierCurveTo(48 + width - 1, 62, 59, 72, 48, 73);
      p.bezierCurveTo(35, 72, 48 - width + 1, 62, 48 - width, 49);
      p.bezierCurveTo(46 - width, 34, 30, 20, 48, 20);
    });
    fillPath(shade, (p) => {
      p.moveTo(51, 23);
      p.quadraticCurveTo(69, 25, 48 + width, 48);
      p.quadraticCurveTo(48 + width - 1, 68, 48, 73);
      p.quadraticCurveTo(59, 63, 59, 52);
      p.quadraticCurveTo(59, 34, 51, 23);
    });
    const brow = "#3a292b";
    const x = features === 1 ? 1.8 : 0;
    for (const side of [-1, 1]) {
      const eye = 48 + side * 8.5 + x;
      oval(brow, eye, 47, 1.75, 2.25);
      stroke(brow, 1.45, (p) => {
        p.moveTo(eye - 2.8, 42.4);
        p.quadraticCurveTo(eye, 41.1, eye + 2.8, 42.5);
      });
    }
    stroke(line, 1.45, (p) => {
      p.moveTo(48 + x, 48.7);
      p.lineTo(46.2 + x, 54.2);
      p.lineTo(49.1 + x, 55);
    });
    stroke(line, 1.85, (p) => {
      p.moveTo(43.8 + x, 61);
      p.quadraticCurveTo(48 + x, features === 2 ? 64.5 : 62, 52 + x, 60.5);
    });
  }

  function accessory(kind, coatColor) {
    if (kind === 0) {
      const frame = "#332f3b";
      stroke(frame, 2.3, (p) => {
        p.roundRect(33, 43, 13, 9, 3);
        p.roundRect(50, 43, 13, 9, 3);
        p.moveTo(46, 46); p.lineTo(50, 46);
        p.moveTo(32, 45); p.lineTo(29, 44);
        p.moveTo(64, 45); p.lineTo(67, 44);
      });
    } else if (kind === 1) {
      fillPath(coatColor, (p) => {
        p.moveTo(22, 29);
        p.bezierCurveTo(25, 15, 34, 11, 47, 11);
        p.bezierCurveTo(60, 11, 69, 16, 72, 29);
        p.quadraticCurveTo(49, 33, 22, 29);
      });
      stroke("#ffffff38", 2.4, (p) => { p.moveTo(26, 27); p.quadraticCurveTo(50, 25, 68, 28); });
      stroke(coatColor, 3.8, (p) => { p.moveTo(55, 29); p.quadraticCurveTo(68, 30, 77, 33); });
    } else if (kind === 2) {
      oval("#edd5a1", 30.2, 55.5, 2.3, 2.7);
    } else if (kind === 3) {
      stroke("#252c3b", 2.4, (p) => {
        p.moveTo(28, 43); p.lineTo(28, 51);
        p.quadraticCurveTo(28, 56, 35, 57);
      });
      oval("#596273", 35, 57, 2.6, 2);
    }
  }

  function render(name) {
    const random = randomFromName(name);
    const choose = (items) => items[Math.floor(random() * items.length)];
    const [base, lit] = choose(BACKGROUNDS);
    const [skin, shade, line] = choose(COMPLEXIONS);
    const [hair, highlight] = choose(HAIR);
    const [cloth, fold, collar] = choose(COATS);
    const hairStyle = Math.floor(random() * 4);
    const clothingStyle = Math.floor(random() * 3);
    const features = Math.floor(random() * 3);
    const width = 18 + Math.floor(random() * 4);
    const extra = Math.floor(random() * 6);

    context.setTransform(1, 0, 0, 1, 0, 0);
    const background = context.createLinearGradient(1, 91, 88, 2);
    background.addColorStop(0, base);
    background.addColorStop(1, lit);
    context.fillStyle = background;
    context.fillRect(0, 0, SIZE, SIZE);
    oval("#ffffff20", 57, 39, 34, 34);
    fillPath("#1e273c20", (p) => {
      p.moveTo(0, 68); p.lineTo(96, 49); p.lineTo(96, 96); p.lineTo(0, 96);
    });

    if (random() > 0.5) context.setTransform(-1, 0, 0, 1, SIZE, 0);
    if (hairStyle === 2) oval(hair, 65, 16, 10, 11);
    hairOutline(hair, hairStyle);
    coat(cloth, fold, collar, skin, shade, clothingStyle);
    face(skin, shade, line, width, features);
    fringe(hair, highlight, hairStyle);
    accessory(extra, cloth);
    return canvas.toDataURL("image/png");
  }

  function get(name) {
    const key = String(name ?? "").trim().normalize("NFC");
    if (!key) return "";
    if (cache.has(key)) return cache.get(key);
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      context = canvas.getContext("2d", { alpha: false });
    }
    if (!context || typeof canvas.toDataURL !== "function") return "";

    let image;
    try {
      image = render(key);
    } catch {
      return "";
    }
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
    cache.set(key, image);
    return image;
  }

  window.MujianPortraits = { get };
})();
