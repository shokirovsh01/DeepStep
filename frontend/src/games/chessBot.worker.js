import { chooseBotMove } from "./chessEngine.js";

self.onmessage = ({ data }) => {
  self.postMessage(chooseBotMove(data.fen, data.level));
};
