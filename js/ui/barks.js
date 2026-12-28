// v0.28.2 mid-fight banter: short dark-noir one-liners (3-8 words) for Rook's crew and the enemy gangs.
// Pure data + a small cooldown picker, so it can be unit-tested in Node without a browser.

// Per-character voices (named crew first, then the enemy types).
export const VOICES = {
  rook: {
    move: ['Round the crates.', 'On me. Keep close.', 'Keep it tight.'],
    shoot: ['I have him.', 'Steady. I have him.', 'Down you go.'],
    crit: ['Right where it hurts.', 'That one counted.'],
    kill: ['Stay down. Nothing personal.', 'Told you. Stay down.'],
    miss: ['Damn. Adjusting my aim.', 'He moved. Again.'],
    hurt: ['That all you got?', 'Still standing. Keep going.'],
    low: ['Not done yet.', 'Takes more than that.'],
    overwatch: ['Move and I drop you.', 'Watched that lane.'],
    owfire: ['Told you not to move.', 'Saw you coming.'],
    boom: ['Barrel went up. Good.', 'That shook the alley.'],
    heal: ['Patch it. Keep moving.', 'Tape it tight.'],
    escalate: ['This is getting messy.', 'Hold the line, crew.'],
    flank: ['Watch the corner!', 'Behind us. Turn!'],
    ko: ['Not… done. Not yet.', "I'm still here."],
  },
  sledge: {
    move: ['Coming through. Move it.', 'Out the way.'],
    shoot: ['Big swing coming.', 'Eat the hammer.'],
    crit: ['Felt that one, huh?', 'Hammer says hello.'],
    kill: ['Nap time, pal.', 'Flattened. Next one, please.'],
    miss: ['Missed. Wall did not.', 'Hold still, rat.'],
    hurt: ['Ha. That tickles.', 'You dented my coat.'],
    low: ['Still got swings left.', 'Not falling yet.'],
    overwatch: ['Come closer. Dare you.', 'Waiting right here.'],
    owfire: ['Walked right into it.', 'Surprise, little man.'],
    boom: ['Now that is a boom!', 'Ha! Love a good bang.'],
    heal: ['Wrap it. I am fine.', 'Just a scratch, doc.'],
    escalate: ['Getting messy. I like it.', 'More of them? Good.'],
    flank: ['Who is behind me?!', 'Oi! Watch my back!'],
    ko: ['Big... guy... falls... hard.'],
  },
  hook: {
    move: ['Slipping round the back.', 'Quiet feet. Stay low.'],
    shoot: ['Clean shot. As planned.', 'Right on cue.'],
    crit: ['Textbook. Absolutely beautiful.', 'Called that one.'],
    kill: ['Nothing personal, friend.', 'One less problem.'],
    miss: ['Tch. Sloppy shot.', 'Wind took it.'],
    hurt: ['Rude. Very rude.', 'You will pay for that.'],
    low: ['Not my best night.', 'Keep it together, Hook.'],
    overwatch: ['Lane is mine.', 'Step out. I dare.'],
    owfire: ['Predictable. Too slow.', 'Right on schedule.'],
    boom: ['Loud. Very loud.', 'There goes the quiet.'],
    heal: ['Stitch it quick.', 'Back in the game.'],
    escalate: ['This is getting messy.', 'Too many guns out.'],
    flank: ['They are on our flank!', 'Check the alley!'],
    ko: ['Not... like this.'],
  },
  knack: {
    move: ['Scurry, scurry. Keep up.', 'Tiny and quick.'],
    shoot: ['Pew! Got eyes on.', 'Holdout says hi.'],
    crit: ['Ha! Right in the knee!', 'Small gun, big ouch!'],
    kill: ['Ha ha! Timber!', 'Told ya I bite!'],
    miss: ['Oops. Meant that.', 'Who moved the target?'],
    hurt: ['Ow! My tail!', 'Hey! That stings!'],
    low: ['Squeak... still here.', 'Need a snack. And a medic.'],
    overwatch: ['Watching. Like a hawk.', 'Nobody sneaks past me.'],
    owfire: ['Gotcha! Ha! Too slow!', 'Sneaky? Not sneaky enough.'],
    boom: ['Whoa! My ears!', 'Ha! Free fireworks!'],
    heal: ['Ooh, nice fresh bandages.', 'Thanks, feels better.'],
    escalate: ['This is getting messy!', 'Lots of big guys today.'],
    flank: ['Eek! Behind you!', 'Corner! Watch the corner!'],
    ko: ['Squeak... down I go.'],
  },
  slab: {
    move: ['Moving up. Stay close.', 'Shield first. Follow me.'],
    shoot: ['Spraying the lane.', 'Keep your heads down.'],
    crit: ['Solid hit. He felt that.', 'That landed hard.'],
    kill: ['One down. Next.', 'Stay down there.'],
    miss: ['Spread too wide.', 'Adjusting fire. Hold on.'],
    hurt: ['My hide holds. Keep going.', 'Barely felt it.'],
    low: ['Hide is cracking.', 'Still holding. Barely.'],
    overwatch: ['Watching the gap.', 'Nobody crosses. Nobody.'],
    owfire: ['Crossed the line.', 'Caught you. Stay there.'],
    boom: ['Brace! Brace for it!', 'That was close.'],
    heal: ['Patched. Good as new.', 'Back to the wall.'],
    escalate: ['Getting messy out here.', 'Hold formation. Stay tight.'],
    flank: ['Flank! Left side!', 'They are behind cover!'],
    ko: ['Wall... came down.'],
  },
  rill: {
    move: ['Slow and hungry.', 'Coming in low.'],
    shoot: ['Chomp. Come closer.', 'Come here. Closer.'],
    crit: ['Crunch. Lovely sound.', 'Felt the bone.'],
    kill: ['Dinner is served.', 'Dragged him under.'],
    miss: ['He slipped away. Next time.', 'Next bite lands.'],
    hurt: ['My scales hold. Fine.', 'Ha. That tickled.'],
    low: ['Bleeding. Still biting.', 'Not sunk yet.'],
    overwatch: ['Waiting in the water.', 'Come to the edge.'],
    owfire: ['Jaws snapped shut. Got you.', 'Too close, friend.'],
    boom: ['Loud thunder. Too loud.', 'Even the water shook.'],
    heal: ['Scales patched. Good.', 'Good as new.'],
    escalate: ['Water is getting red.', 'Messy. Good hunting.'],
    flank: ['Something behind us.', 'Watch the reeds.'],
    ko: ['Sinking... not yet.'],
  },
  pact: {
    move: ['Gliding in. Quietly.', 'Keep low. Stay quiet.'],
    shoot: ['Venom delivered. Enjoy.', 'A little prick.'],
    crit: ['The venom bites deep.', 'Right in the vein.'],
    kill: ['Sleep now. Stay down.', 'Cold blood wins.'],
    miss: ['Hiss. Missed him.', 'He dodged the dart.'],
    hurt: ['Ssss. Careful, friend.', 'You will regret that.'],
    low: ['Need my own kit.', 'Fading. Not finished.'],
    overwatch: ['Coiled and waiting.', 'Watching the door.'],
    owfire: ['Struck first. As always.', 'Too slow. Far too slow.'],
    boom: ['Hsss! Too loud.', 'Cover your ears.'],
    heal: ['Hold still. Patching.', 'Breathe. You are fine.'],
    escalate: ['This is getting messy.', 'More wounded coming.'],
    flank: ['Someone is behind us.', 'Watch the corner!'],
    ko: ['Cold... so cold.'],
  },
  bruno: {
    move: ['Big paws moving.', 'Make a hole.'],
    shoot: ['Boom stick says hello.', 'Knock knock. Open up.'],
    crit: ['Ha! Big hit!', 'That rattled him.'],
    kill: ['Lights out, buddy.', 'Down goes the mutt.'],
    miss: ['Bah. Reload and retry.', 'Too much kick.'],
    hurt: ['Fur is thick.', 'Growl. Again? Really?'],
    low: ['Bear is bleeding.', 'Still got charges.'],
    overwatch: ['Watching. Patiently. Waiting.', 'Come on then.'],
    owfire: ['Boom. Got you.', 'Walked into it.'],
    boom: ['Ha! My kind of music!', 'Beautiful blast! Love it!'],
    heal: ['Tape the fur.', 'Good enough. Back in.'],
    escalate: ['Getting messy. Fun.', 'Blow something up?'],
    flank: ['Behind us! Turn!', 'Watch that corner!'],
    ko: ['Big bear... down.'],
  },
  ash: {
    move: ['Pack moves. Stay close.', 'Flanking left. Cover me.'],
    shoot: ['Snap shot. On target.', 'Tagged. Next one.'],
    crit: ['Pack hunts clean.', 'Right on target.'],
    kill: ['Pack takes another.', 'Down. Move on.'],
    miss: ['Lost him. Recheck angle.', 'Recheck the angle.'],
    hurt: ['Grazed. Fine. Keep moving.', 'Keep moving. Stay sharp.'],
    low: ['Pack, I am hurt.', 'Still in the hunt.'],
    overwatch: ['Eyes on the lane.', 'Waiting. Watching the lane.'],
    owfire: ['Pack saw you.', 'Caught you mid-step.'],
    boom: ['My ears are ringing.', 'That was ours?'],
    heal: ['Patched up. Good to go.', 'Good to hunt.'],
    escalate: ['Hunt is getting messy.', 'Tighten up, pack.'],
    flank: ['Flank! Watch it!', 'They circled us!'],
    ko: ['Pack... goes on.'],
  },
  mica: {
    move: ['Repositioning. Hold on.', 'Finding the angle.'],
    shoot: ['Long shot. Hold breath.', 'Breathe. Steady. Fire.'],
    crit: ['Cold eye. Clean hit.', 'Called it. Right there.'],
    kill: ['One shot. Done.', 'Never saw it.'],
    miss: ['Wind took it. Again.', 'Hold steady. Next shot.'],
    hurt: ['They found me.', 'They found me. Moving now.'],
    low: ['Scope is shaking.', 'Still breathing. Still aiming.'],
    overwatch: ['Scope on the lane.', 'Watching the roof.'],
    owfire: ['Stepped into my scope.', 'Saw you first.'],
    boom: ['Lost my sightline.', 'Smoke everywhere. Lost sight.'],
    heal: ['Steady hands again.', 'Patched. Thanks. Back to it.'],
    escalate: ['Getting messy down there.', 'Too much smoke.'],
    flank: ['They are flanking me!', 'Behind the crates!'],
    ko: ['Scope... goes dark.'],
  },
  // Enemy gangsters
  grat: {
    move: ['Skitter, skitter. Get them.', 'Round the bins.'],
    shoot: ['Cut him! Cut him deep!', 'Hold still, mutt!'],
    crit: ['Heh! Sliced deep!', 'Bleed for me!'],
    kill: ['One less mutt!', 'Heh heh! Down!'],
    miss: ['Slippery little mutt...', 'Stand still, mutt!'],
    hurt: ['Yipe! That hurt!', 'You will pay, mutt!'],
    low: ['Not dying in this alley!', 'Back off! Back off!'],
    overwatch: ['Watching you, mutt.', 'Try it. Try it.'],
    owfire: ['Heh! Got you moving!', 'Too slow, mutt!'],
    boom: ['My ears! My ears!', 'Who lit that?!'],
    heal: ['Tape it, tape it.', 'Still kicking. Barely.'],
    escalate: ['Get them! All of them!', 'Helix wants them down!'],
    taunt: ['Heh heh! Scared yet?', 'Little crew, big mistake.', 'Helix sends its regards.'],
    laugh: ['Heh heh heh!', 'Ha! Look at them!'],
    flank: ['They are behind us!', 'Watch the corner!'],
    ko: ['Helix... will hear...'],
  },
  gboar: {
    move: ['Coming through! Move it!', 'Move, runt. Move!'],
    shoot: ['Smash! Stay down!', 'Club says hi.'],
    crit: ['Ha! Broke something!', 'Ha! Squashed flat!'],
    kill: ['Stay down, runt!', 'Ha! Flattened him!'],
    miss: ['Grah! Missed the runt!', 'Stand still, mutt!'],
    hurt: ['Ha! That tickled!', 'Grah! Again? Really?'],
    low: ['Boar does not fall!', 'Still standing! Come on!'],
    overwatch: ['Come closer, runt.', 'Waiting. Hungry. Come closer.'],
    owfire: ['Ha! Walked into it!', 'Got you! Ha!'],
    boom: ['Grah! Too loud!', 'Who blew that up?!'],
    heal: ['Wrap the hide.', 'Fine. Fine! Keep going!'],
    escalate: ['Crush them all!', 'Boars do not lose!'],
    taunt: ['Ha! Tiny crew!', 'Come get squashed!', 'You call that a gang?'],
    laugh: ['Ha ha! Runt!', 'Hah! Pathetic little crew!'],
    flank: ['Behind! Watch behind!', 'Who hit my back?!'],
    ko: ['Boar... falls... never.'],
  },
  ghound: {
    move: ['Closing in. Spread out.', 'Spread out. Flank them.'],
    shoot: ['Drop him! Drop him now!', 'Fire! Fire! Drop them!'],
    crit: ['Ha! Clean hit!', 'Right through! Ha!'],
    kill: ['Down! Good dog.', 'One less stray.'],
    miss: ['Grr. Missed him.', 'Hold the aim!'],
    hurt: ['Grah! They hit me!', 'You will regret that!'],
    low: ['Need cover! Now!', 'Not done yet!'],
    overwatch: ['Watching the lane.', 'Move and die.'],
    owfire: ['Bad move, stray.', 'Caught you! Stay down!'],
    boom: ['My ears! Ringing!', 'Barrel! Get clear!'],
    heal: ['Patch it quick.', 'Back up. Patch me.'],
    escalate: ['Pin them down!', 'No escape, strays!'],
    taunt: ['Grr. Rook, is it?', 'Strays die in alleys.', 'Helix pays well for you.'],
    laugh: ['Ha! Missed us!', 'Grr-hah! Weak little crew!'],
    flank: ['They flanked us!', 'Watch the corner!'],
    ko: ['Bad... day... for dogs.'],
  },
};

// Species fallbacks for crew without a named voice, and generic pools.
export const SPECIES_VOICE = {
  Wolf: 'ash', Fox: 'hook', Rat: 'knack', Badger: 'slab', Croc: 'rill', Snake: 'pact', Bear: 'bruno',
  Boar: 'gboar', Dog: 'ghound', Rhino: 'slab', Hare: 'pact', Owl: 'mica', Raccoon: 'knack', Cat: 'hook', Otter: 'knack', Buffalo: 'sledge',
};

export const GENERIC = {
  crew: {
    move: ['Moving up. Stay close.', 'Keep tight. Stay close.'],
    shoot: ['Taking the shot.', 'On target. Firing.'],
    crit: ['That one hurt.', 'Clean hit. He felt it.'],
    kill: ['One down. Next.', 'Stay down. Please.'],
    miss: ['Missed. Again. Damn.', 'Hold still. Next shot.'],
    hurt: ['Gah. Fine. Keep going.', 'Keep going. Do not stop.'],
    low: ['I am hurt bad.', 'Still standing. Keep going.'],
    overwatch: ['Watching the lane.', 'Holding here. Watching.'],
    owfire: ['Caught you. Stay there.', 'Saw you move.'],
    boom: ['That was loud.', 'Cover! Get to cover!'],
    heal: ['Patched up. Good to go.', 'Thanks, doc. Needed that.'],
    escalate: ['This is getting messy.', 'Keep your heads down.'],
    flank: ['Watch the corner!', 'Too close! Back off!'],
    ko: ['Down... not out.'],
  },
  enemy: {
    move: ['Closing in. Spread out.', 'Spread out. Flank them.'],
    shoot: ['Drop them! All of them!', 'Fire! Drop them!'],
    crit: ['Ha! Got him!', 'That hurt, huh?'],
    kill: ['One down! Next!', 'Stay down, stray!'],
    miss: ['Grr. Missed him.', 'Hold still, stray!'],
    hurt: ['Gah! They hit me!', 'You will pay!'],
    low: ['Fall back! Fall back!', 'Not done yet!'],
    overwatch: ['Watching you. Move and die.', 'Move and die.'],
    owfire: ['Bad move. Very bad.', 'Caught you! Stay down!'],
    boom: ['What was that?!', 'Get clear! Get clear!'],
    heal: ['Patch it. Quick.', 'Back up. Patch me.'],
    escalate: ['Finish them! All of them!', 'No escape! None!'],
    taunt: ['Ha! Is that all?', 'Little crew, big mistake.', 'You picked the wrong alley.'],
    laugh: ['Ha ha! Look at them!', 'Heh heh! Too easy!'],
    flank: ['Behind us! Turn around!', 'Watch the corner!'],
    ko: ['Down... not out.'],
  },
};

export const BARK_KINDS = ['move', 'shoot', 'crit', 'kill', 'miss', 'hurt', 'low', 'overwatch', 'owfire', 'boom', 'heal', 'escalate', 'taunt', 'laugh', 'flank', 'ko'];

export function barkPool(heroId, kind, side = 'player', species = '') {
  const v = VOICES[heroId] || VOICES[SPECIES_VOICE[species] || ''];
  const g = GENERIC[side === 'enemy' ? 'enemy' : 'crew'];
  if (kind === 'revive') kind = 'heal';
  const list = (v && v[kind]) || g[kind] || (v && v.shoot) || g.shoot;
  return list || [];
}

export function wordCount(s) { return String(s).trim().split(/\s+/).filter(Boolean).length; }

// Cooldown picker. Keeps the screen clean: a global gap between any two bubbles, a per-speaker
// gap, at most `maxLive` bubbles alive at once, and a per-kind chance so routine moves stay quiet.
export function createBarkDirector(opts = {}) {
  const globalGap = opts.globalGap ?? 1900;
  const speakerGap = opts.speakerGap ?? 5200;
  const maxLive = opts.maxLive ?? 2;
  const life = opts.life ?? 2100;
  const rand = opts.rand || Math.random;
  const chance = { move: 0.3, shoot: 0.45, hurt: 0.5, escalate: 1, crit: 0.8, kill: 0.85, miss: 0.5, low: 0.9, overwatch: 0.5, owfire: 0.8, boom: 0.8, heal: 0.7, taunt: 0.7, laugh: 0.7, flank: 0.8, ko: 1, ...(opts.chance || {}) };
  const priority = { ko: 5, kill: 4, low: 4, crit: 3, escalate: 3, boom: 3, owfire: 3, flank: 3, heal: 2, hurt: 2, miss: 2, taunt: 2, laugh: 2, overwatch: 1, shoot: 1, move: 0 };
  let lastAny = -1e9;
  const lastBy = new Map();
  const live = [];
  const recent = [];
  const once = new Set();
  return {
    reset() { lastAny = -1e9; lastBy.clear(); live.length = 0; recent.length = 0; once.clear(); },
    // once-keys (e.g. 'escalate2') fire a single time per fight
    pick(now, speaker, kind, pool, onceKey) {
      if (!pool || !pool.length) return null;
      if (onceKey && once.has(onceKey)) return null;
      for (let i = live.length - 1; i >= 0; i--) if (live[i] <= now) live.splice(i, 1);
      const pr = priority[kind] ?? 1;
      const gap = pr >= 4 ? globalGap * 0.45 : globalGap;
      if (now - lastAny < gap) return null;
      if (live.length >= maxLive && pr < 4) return null;
      const lb = lastBy.get(speaker);
      if (lb != null && now - lb < (pr >= 4 ? speakerGap * 0.4 : speakerGap)) return null;
      if (rand() > (chance[kind] ?? 0.6)) { lastBy.set(speaker, now - speakerGap * 0.6); return null; }
      let choices = pool.filter((t) => !recent.includes(t));
      if (!choices.length) choices = pool;
      const text = choices[Math.floor(rand() * choices.length)];
      recent.push(text); if (recent.length > 8) recent.shift();
      lastAny = now;
      lastBy.set(speaker, now);
      live.push(now + life);
      if (onceKey) once.add(onceKey);
      return text;
    },
  };
}
