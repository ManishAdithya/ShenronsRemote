// The sample photo that travels from the phone to the television: a night coast, painted in code.
export function paintPhoto(g, W, H) {
  const sky = g.createLinearGradient(0, 0, 0, H * .7)
  sky.addColorStop(0, '#02121a'); sky.addColorStop(.55, '#0a4650'); sky.addColorStop(1, '#e8b77a')
  g.fillStyle = sky; g.fillRect(0, 0, W, H)
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(230,255,245,${rnd() * .7})`; const s = rnd() * 2.2; g.fillRect(rnd() * W, rnd() * H * .38, s, s) }
  g.globalCompositeOperation = 'lighter'
  for (let k = 0; k < 70; k++) {
    const x = W * (.12 + k / 88), y = H * (.24 + Math.sin(k * .17) * .07), b = g.createLinearGradient(0, y - H * .22, 0, y + H * .1)
    b.addColorStop(0, 'rgba(20,255,160,0)'); b.addColorStop(.8, `rgba(50,255,170,${.05 + .06 * Math.sin(k * .5) ** 2})`); b.addColorStop(1, 'rgba(20,255,160,0)')
    g.fillStyle = b; g.fillRect(x, y - H * .22, W / 40, H * .34)
  }
  g.globalCompositeOperation = 'source-over'
  const ridge = (base, height, rough, colour, phase) => {
    g.fillStyle = colour; g.beginPath(); g.moveTo(0, H)
    for (let x = 0; x <= W; x += 4) {
      const u = x / W
      const y = Math.abs(Math.sin(u * 5.1 + phase)) * .6 + Math.abs(Math.sin(u * 11.7 + phase * 2)) * .28 + Math.abs(Math.sin(u * 31 + phase)) * .08 * rough + Math.abs(Math.sin(u * 77)) * .03 * rough
      g.lineTo(x, H * (base - y * height))
    }
    g.lineTo(W, H); g.fill()
  }
  ridge(.66, .16, 1, '#2c6a6c', .4); ridge(.68, .13, 1, '#13474c', 1.9); ridge(.7, .08, 1, '#072a30', 3.1)
  const sea = g.createLinearGradient(0, H * .69, 0, H)
  sea.addColorStop(0, '#c99a6b'); sea.addColorStop(.2, '#2b6a68'); sea.addColorStop(1, '#021318')
  g.fillStyle = sea; g.fillRect(0, H * .69, W, H * .31)
  for (let i = 0; i < 330; i++) {
    const d = rnd(), y = H * (.695 + d * .3), l = (20 + rnd() * 130) * (.3 + d)
    g.fillStyle = `rgba(${rnd() > .5 ? '255,214,160' : '110,255,205'},${.14 * (1 - d * .7)})`; g.fillRect(rnd() * W - l / 2, y, l, 1 + d * 2.4)
  }
  g.fillStyle = '#010b0e'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * .8)
  g.bezierCurveTo(W * .1, H * .77, W * .2, H * .87, W * .36, H * .93); g.lineTo(W * .5, H); g.fill()
}
