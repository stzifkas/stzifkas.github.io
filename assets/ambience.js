// A soft wind in the trees. Audio is created only after the listener opts in.
const sound = document.querySelector(".sound");
if (window.AudioContext) {
  sound.hidden = false;
  let forest;

  function createWind() {
    const context = new AudioContext();
    const noise = context.createBuffer(2, context.sampleRate * 6, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = noise.getChannelData(channel);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;

    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 480;
    filter.Q.value = -4;
    for (const [speed, depth] of [[.072, 165], [.19, 62], [.037, 110]]) {
      const breeze = context.createOscillator();
      const gain = context.createGain();
      breeze.frequency.value = speed;
      gain.gain.value = depth;
      breeze.connect(gain).connect(filter.frequency);
      breeze.start();
    }

    const level = context.createGain();
    level.gain.setValueAtTime(0, context.currentTime);
    level.gain.linearRampToValueAtTime(.32, context.currentTime + 1.5);
    source.connect(filter).connect(level).connect(context.destination);
    source.start();
    return context;
  }

  function stopWind() {
    forest?.close();
    forest = null;
    sound.setAttribute("aria-pressed", "false");
    sound.title = "Play forest ambience";
  }

  sound.addEventListener("click", () => {
    if (forest) return stopWind();
    forest = createWind();
    forest.resume().catch(stopWind);
    sound.setAttribute("aria-pressed", "true");
    sound.title = "Mute forest ambience";
  });
  window.addEventListener("pagehide", stopWind);
}
