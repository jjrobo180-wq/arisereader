// Before anything else saves: a full device storage makes room instead of quietly not saving (lib/roomyStorage.ts).
import { installRoomyStorage } from "./roomyStorage";

installRoomyStorage();
