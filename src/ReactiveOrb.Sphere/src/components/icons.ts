import { Bomb, Eye, Pencil, Plus, RefreshCw, Trash, type LucideIcon } from 'lucide-react';
import type { RequestKind } from '../lib/traffic';

export const REQUEST_ICONS: Readonly<Record<RequestKind, LucideIcon>> = {
  GET: Eye,
  POST: Plus,
  PUT: RefreshCw,
  PATCH: Pencil,
  DELETE: Trash,
  CHAOS: Bomb,
};
