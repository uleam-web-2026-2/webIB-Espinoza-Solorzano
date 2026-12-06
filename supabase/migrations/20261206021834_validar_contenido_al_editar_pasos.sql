-- Una fila antigua puede quedar incompleta mientras se organiza el borrador.
-- Las escrituras del contenido y el envío a revisión conservan su validación.
CREATE FUNCTION tutorhub_interno.validar_contenido_paso()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF (NEW.instruccion ~ '[^[:space:]]'
        AND tutorhub_interno.url_contenido(NEW.captura_url)
        AND (NEW.pagina_url IS NULL OR tutorhub_interno.url_contenido(NEW.pagina_url))) IS FALSE THEN
        RAISE EXCEPTION 'Revise la instrucción y las direcciones del paso.'
            USING ERRCODE = '23514',
                  SCHEMA = 'public',
                  TABLE = 'pasos_tutorial',
                  CONSTRAINT = 'paso_contenido_valido';
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION tutorhub_interno.validar_contenido_paso()
FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_validar_contenido_paso
BEFORE INSERT OR UPDATE OF instruccion, captura_url, pagina_url
ON public.pasos_tutorial
FOR EACH ROW EXECUTE FUNCTION tutorhub_interno.validar_contenido_paso();

ALTER TABLE public.pasos_tutorial DROP CONSTRAINT paso_contenido_valido;
