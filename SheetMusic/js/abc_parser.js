const AbcParser = {
  SCALE: ["C", "D", "E", "F", "G", "A", "B"],

  DOT_MAP: {
    "": "3/2", "3/2": "",
    "2": "3",  "3": "2",
    "4": "6",  "6": "4",
    "/2": "3/4", "3/4": "/2",
    "/4": "3/8", "3/8": "/4"
  },

  parse(token) {
    const match = token.match(
      /^(\s*\(*)([.~HLMOPSTuv]*)([\^_=]{0,2})([A-Ga-g])([,']*)(\d*(?:\/\d+)?)(\-?)(.*)$/
    );
    if (!match) return null;

    return {
      leading: match[1],
      articulation: match[2],
      accidental: match[3],
      letter: match[4],
      octaveMarks: match[5],
      duration: match[6],
      tie: match[7],
      trailing: match[8]
    };
  },

  serialize(parts) {
    return (
      parts.leading +
      parts.articulation +
      parts.accidental +
      parts.letter +
      parts.octaveMarks +
      parts.duration +
      parts.tie +
      parts.trailing
    );
  },

  shiftPitch(parts, stepDelta) {
    const isLower = parts.letter === parts.letter.toLowerCase();
    let octave = isLower ? 1 : 0;

    for (const ch of parts.octaveMarks) {
      if (ch === "'") octave += 1;
      if (ch === ",") octave -= 1;
    }

    const stepIndex = this.SCALE.indexOf(parts.letter.toUpperCase());
    const absoluteStep = octave * 7 + stepIndex + stepDelta;

    const newOctave = Math.floor(absoluteStep / 7);
    const newStepIndex = ((absoluteStep % 7) + 7) % 7;
    const baseLetter = this.SCALE[newStepIndex];

    if (newOctave >= 1) {
      parts.letter = baseLetter.toLowerCase();
      parts.octaveMarks = "'".repeat(newOctave - 1);
    } else {
      parts.letter = baseLetter.toUpperCase();
      parts.octaveMarks = ",".repeat(Math.abs(newOctave));
    }
  },

  applyChanges(token, changes) {
    const parts = this.parse(token);
    if (!parts) return token;

    if (changes.pitchDelta) {
      this.shiftPitch(parts, changes.pitchDelta);
    }

    if (changes.accidental !== undefined) {
      parts.accidental = parts.accidental === changes.accidental ? "" : changes.accidental;
    }

    if (changes.duration !== undefined) {
      parts.duration = changes.duration;
    }

    if (changes.toggleDot && this.DOT_MAP[parts.duration] !== undefined) {
      parts.duration = this.DOT_MAP[parts.duration];
    }

    if (changes.toggleArticulation) {
      const sym = changes.toggleArticulation;
      parts.articulation = parts.articulation.includes(sym)
        ? parts.articulation.replace(sym, "")
        : parts.articulation + sym;
    }

    if (changes.toggleTie) {
      parts.tie = parts.tie === "-" ? "" : "-";
    }

    return this.serialize(parts);
  }
};