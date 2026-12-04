#!/usr/bin/env python3
import unittest
from v2_reconciliation_plan import classify, category
class ReconciliationPlanTest(unittest.TestCase):
    def test_exact_identity(self):
        for ui,core,common,expected in [
            ("x","x","y","identical"), (None,None,"x","identical"),
            ("x","y","x","core-only"), ("y","x","x","ui-only"),
            ("y","z","x","both-changed"), (None,"x","x","ui-only"),
            ("x",None,"x","core-only"), (None,"y","x","both-changed"),
            ("x","y",None,"both-changed"), (None,"x",None,"core-only"),
            ("x",None,None,"ui-only")]:
            with self.subTest(ui=ui,core=core,common=common):
                self.assertEqual(classify(ui,core,common),expected)
    def test_categories(self):
        for path,expected in [
            ("backend/supabase/functions/gameplay/index.ts","generated-edge"),
            ("backend/supabase/functions/coop/index.ts","generated-edge"),
            ("backend/supabase/migrations/20261203.sql","migration"),
            ("backend/src/server/combat/__tests__/replay.ts","test"),
            ("apps/mobile/src/core/state.ts","mobile"),
            ("backend/online/gameplay.ts","backend"),
            ("docs/2-0/README.md","other")]:
            self.assertEqual(category(path),expected)
if __name__ == "__main__":
    unittest.main()
