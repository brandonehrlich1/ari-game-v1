const integrity = {
  "https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js": "sha384-oBAqwJ0tv9zzKlbIZyBhhXlEvU/PMrSMqDyOHlEZVC8xWHx4yPySuS7vRikRcYFq",
  "https://unpkg.com/aframe-look-at-component@1.0.0/dist/aframe-look-at-component.min.js": "sha384-4YyXbc6bq3ZG/ZHJzTqDyMKT2OHnBfCx+UwMBThshm31r671APoznmOUyL0ct6Jv",
  "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js": "sha384-vE8hbVJ4lezako5rlvE7bY0BVzWlFhZncPlckrqNwcUQpVtgbENTgZ8TBbnPjZre",
  "https://aframe.io/releases/1.5.0/aframe.min.js": "sha384-Q1xJxUu3g9dfxTQcxLUjh6fUzeztZikm/bryr9+vQ/OT6MIrfMvjxeYlvtA/B5ES"
};
export function pin(script, url) {
  if (!integrity[url]) throw new Error("Unknown game dependency");
  script.crossOrigin="anonymous";
  script.integrity=integrity[url];
  script.src=url;
}
