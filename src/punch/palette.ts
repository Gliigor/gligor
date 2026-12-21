// Body, markings, leather and headband. The bright base also identifies seats in the UI.
export const kits = [
  { body: "#a8f047", light: "#e5ff80", shade: "#54bf50", dark: "#148d64", mitt: "#a9ed29", seam: "#36a333", band: "#ff423e", trim: "#be1b4f" },
  { body: "#ff789b", light: "#ffbeb5", shade: "#ec4277", dark: "#af306f", mitt: "#ff4883", seam: "#cc1968", band: "#ab69ff", trim: "#6c3fc6" },
  { body: "#47def8", light: "#9fffee", shade: "#389ef0", dark: "#4654af", mitt: "#328dff", seam: "#4443c7", band: "#ffdc3c", trim: "#fa8521" },
  { body: "#ffc046", light: "#ffed7b", shade: "#f27b2e", dark: "#cc4552", mitt: "#ff9d18", seam: "#ef4d23", band: "#6448bd", trim: "#342878" },
];

export const COLORS = kits.map(kit => kit.body);
