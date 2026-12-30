-- Agent platform signal: a one-off maintenance item was logged (#846).
-- Feeds the code-only repeat-issue skill (three of the same category in 90 days suggests a
-- recurring preventive check). Only for orgs that turned agents on; never blocks the insert.

CREATE OR REPLACE FUNCTION public.agent_enqueue_maintenance_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org UUID;
BEGIN
  IF NEW.recurrence_series_id IS NOT NULL OR NEW.category IS NULL OR NEW.property_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT p.organization_id INTO v_org FROM public.properties p WHERE p.id = NEW.property_id;
  IF v_org IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.agent_org_settings s WHERE s.organization_id = v_org AND s.enabled
  ) THEN
    RETURN NEW;
  END IF;

  PERFORM public.enqueue_agent_event(
    v_org,
    NEW.property_id,
    NULL,
    'maintenance.item_created',
    'property',
    NEW.property_id::text,
    jsonb_build_object('maintenanceItemId', NEW.id, 'category', NEW.category),
    'maintenance.item_created:' || NEW.property_id::text || ':' || lower(NEW.category),
    60
  );
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'agent_enqueue_maintenance_item: %', SQLERRM;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.agent_enqueue_maintenance_item() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS agent_enqueue_maintenance_item ON public.maintenance_items;
CREATE TRIGGER agent_enqueue_maintenance_item
  AFTER INSERT ON public.maintenance_items
  FOR EACH ROW
  EXECUTE FUNCTION public.agent_enqueue_maintenance_item();
