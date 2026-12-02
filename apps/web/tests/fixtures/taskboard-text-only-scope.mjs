/** The loopback fixture uses text and in-process tools without child processes. */
export const inject = ['taskboardController']

export function apply(ctx) {
  const stops = ctx.taskboardController.stops
  const attach = stops.attach
  ctx.effect(() => {
    stops.attach = (owner, client) => attach.call(stops, owner, client, () => Promise.resolve({
      state: 'empty', source: 'loopback fixture without child tools',
    }))
    return () => { stops.attach = attach }
  })
}
