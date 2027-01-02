// Sculptural minimalist vector silhouettes for Arise Water · Tide companion shapes (viewBox 0 0 240 240).
// Every shape is smooth, balanced, and designed to clip the live animated liquid canvas cleanly inside it.
import type { WaterShapeId } from "@shared/waterTide";

export type ShapeDef = {
  id: WaterShapeId;
  /** Primary silhouette path (used as both outline and liquid clip path) */
  path: string;
  /** Optional subtle inner line detail (e.g. handle seam or ear inner) */
  detail?: string;
  /** Optional serene minimalist closed-eye / highlight marks */
  eyes?: { cx: number; cy: number; r?: number }[];
  /** Vertical liquid fill range inside the 0..240 viewBox */
  topY: number;
  bottomY: number;
};

export const SHAPE_DEFS: Record<Exclude<WaterShapeId, "ocean">, ShapeDef> = {
  drop: {
    id: "drop",
    path: "M120 18 C120 18 46 98 46 150 C46 193 79 224 120 224 C161 224 194 193 194 150 C194 98 120 18 120 18 Z",
    detail: "M82 138 C76 164 88 190 108 198",
    eyes: [{ cx: 100, cy: 150 }, { cx: 140, cy: 150 }],
    topY: 22,
    bottomY: 222,
  },
  llama: {
    id: "llama",
    path: "M88 26 C95 26 100 36 101 50 C106 49 112 49 116 50 C118 34 123 24 130 24 C138 24 142 36 141 56 C149 62 153 72 152 84 C151 94 145 101 138 105 L140 124 C164 126 184 136 190 156 C194 168 192 184 185 196 L185 212 C185 220 177 224 168 224 C160 224 154 219 154 211 L154 202 L94 202 L94 211 C94 219 88 224 79 224 C70 224 63 220 63 212 L63 184 C52 178 46 166 48 152 C50 136 62 126 78 124 L80 96 C72 89 69 78 72 67 C74 58 80 53 86 51 C84 36 82 26 88 26 Z",
    detail: "M90 138 C110 135 130 135 144 139",
    eyes: [{ cx: 100, cy: 76 }, { cx: 124, cy: 76 }],
    topY: 26,
    bottomY: 222,
  },
  whale: {
    id: "whale",
    path: "M28 134 C28 96 66 72 118 72 C164 72 194 94 202 122 C205 110 212 96 220 92 C226 89 229 98 222 108 C218 114 214 122 214 128 C218 132 225 136 226 144 C227 151 218 154 208 148 C196 168 164 188 114 188 C62 188 28 168 28 134 Z",
    detail: "M58 166 C82 178 126 178 156 166",
    eyes: [{ cx: 70, cy: 132 }],
    topY: 74,
    bottomY: 186,
  },
  bear: {
    id: "bear",
    path: "M64 40 C80 40 92 50 96 64 C104 61 112 60 120 60 C128 60 136 61 144 64 C148 50 160 40 176 40 C193 40 206 54 206 71 C206 83 199 94 188 99 C198 114 204 134 204 154 C204 196 168 220 120 220 C72 220 36 196 36 154 C36 134 42 114 52 99 C41 94 34 83 34 71 C34 54 47 40 64 40 Z",
    detail: "M96 148 C96 134 106 126 120 126 C134 126 144 134 144 148 C144 162 134 170 120 170 C106 170 96 162 96 148 Z",
    eyes: [{ cx: 92, cy: 118 }, { cx: 148, cy: 118 }],
    topY: 42,
    bottomY: 218,
  },
  cat: {
    id: "cat",
    path: "M58 34 C66 34 82 54 90 66 C100 62 110 60 120 60 C130 60 140 62 150 66 C158 54 174 34 182 34 C191 34 194 60 189 88 C198 106 202 128 202 150 C202 194 168 220 120 220 C72 220 38 194 38 150 C38 128 42 106 51 88 C46 60 49 34 58 34 Z",
    detail: "M112 138 L120 145 L128 138",
    eyes: [{ cx: 92, cy: 122 }, { cx: 148, cy: 122 }],
    topY: 36,
    bottomY: 218,
  },
  flask: {
    id: "flask",
    path: "M84 20 L156 20 C162 20 166 24 166 30 L166 48 C166 53 163 56 158 57 L166 64 C174 71 178 81 178 92 L178 194 C178 210 165 222 149 222 L91 222 C75 222 62 210 62 194 L62 92 C62 81 66 71 74 64 L82 57 C77 56 74 53 74 48 L74 30 C74 24 78 20 84 20 Z",
    detail: "M76 58 L164 58 M146 106 L166 106 M146 138 L166 138 M146 170 L166 170 M146 200 L166 200",
    topY: 58,
    bottomY: 220,
  },
  tumbler: {
    id: "tumbler",
    path: "M112 14 L128 14 L126 38 L174 38 C178 38 181 41 180 45 L178 66 L194 66 C206 66 214 75 214 88 L214 134 C214 147 205 156 193 156 L172 156 L165 210 C164 217 158 222 151 222 L89 222 C82 222 76 217 75 210 L60 45 C59 41 62 38 66 38 L114 38 Z",
    detail: "M176 80 L191 80 C197 80 200 84 200 90 L200 132 C200 138 197 142 191 142 L173 142",
    topY: 42,
    bottomY: 220,
  },
  cloud: {
    id: "cloud",
    path: "M72 184 C44 184 22 163 22 136 C22 113 38 94 60 89 C66 61 90 42 120 42 C149 42 173 60 179 86 C202 88 218 108 218 134 C218 162 196 184 168 184 Z",
    detail: "M64 156 C86 168 154 168 176 156",
    eyes: [{ cx: 98, cy: 130 }, { cx: 142, cy: 130 }],
    topY: 46,
    bottomY: 182,
  },
};
