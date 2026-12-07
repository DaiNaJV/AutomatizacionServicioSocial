"""Pruebas de aceptación: una por requisito de 2-alcance.md. Se ejecutan en la nube antes de cada corrida.

    python -m unittest discover -s flujo/pruebas -v
"""
from __future__ import annotations

import csv
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path

FLUJO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(FLUJO))

import avisos  # noqa: E402
import proceso1_inscripcion as p1  # noqa: E402
import proceso2_horas as p2  # noqa: E402
import proceso3_liberacion as p3  # noqa: E402
from comun import crear_contexto, leer_csv  # noqa: E402

KARDEX = "control,nombre,carrera,semestre,creditos,correo\n"
PROGRAMAS = ("id,programa,dependencia,responsable,correo_responsable,cupo,carreras\n"
             "G,General,Dependencia General,Resp G,g@x.mx,5,Ingeniería Industrial;Ingeniería en Sistemas Computacionales\n"
             "S,Sistemas,Depto Sistemas,Resp S,s@x.mx,1,Ingeniería en Sistemas Computacionales\n")


class Base(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.ent, self.sal = self.dir / "entrada", self.dir / "salida"
        self.ent.mkdir()

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def archivos(self, **contenido):
        for nombre, texto in contenido.items():
            (self.ent / f"{nombre}.csv").write_text(texto, encoding="utf-8")

    def correr(self, fecha):
        resultados = {}
        for n, mod in (("p1", p1), ("p2", p2), ("p3", p3)):
            ctx = crear_contexto(self.ent, self.sal, fecha)
            resultados[n] = mod.ejecutar(ctx)
            resultados[n + "_ctx"] = ctx
        resultados["resumen"] = avisos.generar_reportes(crear_contexto(self.ent, self.sal, fecha))
        return resultados

    def exp(self, res, control):
        return next(e for e in res["p1"] if e["control"] == control)

    def avisos_de(self, para):
        return [a for a in leer_csv(self.sal / "avisos.csv") if a["para"] == para]


class Inscripcion(Base):
    def setUp(self):
        super().setUp()
        self.archivos(kardex=KARDEX + "A1,Ana Uno,Ingeniería en Sistemas Computacionales,8,78,a@x.mx\n"
                                     "B2,Beto Dos,Ingeniería Industrial,8,69.9,b@x.mx\n"
                                     "C3,Caro Tres,Ingeniería en Sistemas Computacionales,8,90,c@x.mx\n"
                                     "D4,Dani Cuatro,Ingeniería en Logística,8,90,d@x.mx\n"
                                     "E5,Error Cinco,Ingeniería Industrial,8,setenta,e@x.mx\n",
                      programas=PROGRAMAS,
                      solicitudes="fecha,control\n2026-12-01,A1\n2026-12-01,B2\n2026-12-01,ZZ9\n2026-12-02,A1\n2026-12-02,C3\n2026-12-02,D4\n")

    def test_RF01_valida_contra_kardex_y_registra_errores(self):
        res = self.correr("2026-12-02")
        problemas = " ".join(e["problema"] for e in res["p1_ctx"].errores)
        self.assertIn("no está en el kárdex", problemas)          # ZZ9
        self.assertIn("créditos inválidos", problemas)            # E5 con "setenta"
        self.assertNotIn("ZZ9", [e["control"] for e in res["p1"]])

    def test_RF02_rechaza_menos_de_70_por_ciento_y_dice_cuanto_falta(self):
        res = self.correr("2026-12-02")
        b = self.exp(res, "B2")
        self.assertEqual(b["estado"], "rechazada")
        self.assertIn("0.1", b["motivo"])

    def test_RF01b_descarta_solicitudes_duplicadas(self):
        res = self.correr("2026-12-02")
        self.assertEqual(sum(e["control"] == "A1" for e in res["p1"]), 1)
        self.assertTrue(any("repetida" in e["problema"] for e in res["p1_ctx"].errores))

    def test_RF04_asigna_el_programa_mas_afin_con_cupo(self):
        res = self.correr("2026-12-02")
        self.assertEqual(self.exp(res, "A1")["programa_id"], "S")   # el de su carrera
        self.assertEqual(self.exp(res, "C3")["programa_id"], "G")   # S ya está lleno (cupo 1)

    def test_RF05_sin_cupo_pasa_a_la_oficina(self):
        res = self.correr("2026-12-02")
        self.assertEqual(self.exp(res, "D4")["estado"], "sin_cupo")
        self.assertTrue(any("Dani Cuatro" in a["asunto"] and a["excepcion"] == "si" for a in self.avisos_de("oficina")))

    def test_RF06_reasigna_si_la_dependencia_rechaza(self):
        self.archivos(respuestas_dependencias="fecha,control,programa_id,decision,motivo\n2026-12-02,A1,S,rechaza,Sin lugar\n2026-12-03,A1,G,acepta,\n")
        res = self.correr("2026-12-03")
        a = self.exp(res, "A1")
        self.assertEqual((a["programa_id"], a["estado"], a["fecha_inicio"]), ("G", "en_servicio", "2026-12-03"))

    def test_RF07_aceptacion_tacita_y_fechas(self):
        res = self.correr("2026-12-03")
        self.assertEqual(self.exp(res, "A1")["estado"], "esperando_aceptacion")
        res = self.correr("2026-12-04")
        a = self.exp(res, "A1")
        self.assertEqual((a["estado"], a["forma_aceptacion"], a["fecha_inicio"], a["fecha_minima_fin"], a["fecha_maxima_fin"]),
                         ("en_servicio", "tacita", "2026-12-04", "2027-06-04", "2028-12-04"))


class Horas(Base):
    def setUp(self):
        super().setUp()
        self.archivos(kardex=KARDEX + "A1,Ana Uno,Ingeniería en Sistemas Computacionales,8,78,a@x.mx\n",
                      programas=PROGRAMAS, solicitudes="fecha,control\n2026-01-05,A1\n",
                      respuestas_dependencias="fecha,control,programa_id,decision,motivo\n2026-01-06,A1,S,acepta,\n")

    def test_RF08_valida_reportes(self):
        self.archivos(reportes="fecha,control,periodo,horas,actividades\n"
                               "2026-01-01,A1,1,100,antes del inicio\n2026-03-06,A1,1,0,cero\n2026-03-06,A1,1,251,demasiadas\n"
                               "2026-03-06,A1,x,100,periodo malo\n2026-03-06,NOEXISTE,1,100,sin servicio\n"
                               "2026-03-06,A1,1,150,valido\n2026-03-07,A1,1,150,duplicado\n")
        res = self.correr("2026-03-20")
        self.assertEqual(len(res["p2_ctx"].errores), 6)
        self.assertEqual(res["p2"][0]["horas_confirmadas"], "150")

    def test_RF09_confirmacion_tacita_a_los_5_dias(self):
        self.archivos(reportes="fecha,control,periodo,horas,actividades\n2026-03-06,A1,1,150,x\n")
        self.assertEqual(self.correr("2026-03-10")["p2"][0]["horas_confirmadas"], "0")
        self.assertEqual(self.correr("2026-03-11")["p2"][0]["horas_confirmadas"], "150")

    def test_RF11_atipico_requiere_confirmacion_y_escala(self):
        self.archivos(reportes="fecha,control,periodo,horas,actividades\n2026-03-06,A1,1,220,x\n")
        res = self.correr("2026-03-15")
        self.assertEqual(res["p2"][0]["horas_confirmadas"], "0")      # no se confirma solo
        self.assertFalse(any(a["excepcion"] == "si" for a in self.avisos_de("oficina")))
        self.correr("2026-03-16")                                      # 10 días
        self.assertTrue(any("atípico" in a["asunto"] for a in self.avisos_de("oficina")))
        self.archivos(confirmaciones="fecha,control,periodo,decision,horas_confirmadas,nota\n2026-03-08,A1,1,ajusta,180,Ajuste\n")
        self.assertEqual(self.correr("2026-03-16")["p2"][0]["horas_confirmadas"], "180")


class Liberacion(Base):
    def setUp(self):
        super().setUp()
        self.archivos(kardex=KARDEX + "A1,Ana Uno,Ingeniería en Sistemas Computacionales,8,78,a@x.mx\n",
                      programas=PROGRAMAS, solicitudes="fecha,control\n2026-01-05,A1\n",
                      respuestas_dependencias="fecha,control,programa_id,decision,motivo\n2026-01-06,A1,S,acepta,\n",
                      reportes="fecha,control,periodo,horas,actividades\n2026-02-20,A1,1,170,x\n2026-03-20,A1,2,170,x\n2026-04-20,A1,3,170,x\n")

    def test_RF10_cierre_solo_con_500_horas_y_6_meses(self):
        res = self.correr("2026-05-30")                                 # 510 h pero menos de 6 meses
        self.assertEqual(res["p3"][0]["estado"], "horas_completas")
        res = self.correr("2026-07-06")                                 # ya pasó el periodo mínimo
        self.assertEqual(res["p3"][0]["estado"], "esperando_evaluacion")

    def test_RF12_libera_y_genera_constancia(self):
        self.archivos(evaluaciones="fecha,control,puntualidad,calidad,iniciativa,equipo,responsabilidad,comentario\n2026-07-07,A1,3,3,2,3,3,\n")
        res = self.correr("2026-07-07")
        f = res["p3"][0]
        self.assertEqual((f["estado"], f["folio"]), ("liberado", "CL-2026-0001"))
        pdf = (self.sal / "3_liberacion" / "constancias" / "CL-2026-0001.pdf").read_bytes()
        self.assertTrue(pdf.startswith(b"%PDF-1.4") and pdf.rstrip().endswith(b"%%EOF") and len(f["codigo_verificacion"]) == 12)

    def test_RF13_casos_para_la_oficina(self):
        self.archivos(evaluaciones="fecha,control,puntualidad,calidad,iniciativa,equipo,responsabilidad,comentario\n2026-07-07,A1,2,1,2,1,2,Bajo\n")
        self.assertEqual(self.correr("2026-07-07")["p3"][0]["estado"], "evaluacion_baja")
        (self.ent / "evaluaciones.csv").unlink()
        self.assertEqual(self.correr("2026-07-13")["p3"][0]["estado"], "evaluacion_pendiente")   # 7 días sin evaluación
        self.archivos(reportes="fecha,control,periodo,horas,actividades\n2026-02-20,A1,1,170,x\n")
        res = self.correr("2026-05-06")                                                           # 75 días sin reportar
        self.assertEqual(res["p2"][0]["estado"], "posible_abandono")


class Reportes(Base):
    def test_RF14_un_reporte_por_interesado(self):
        datos = FLUJO / "entrada"
        for f in datos.glob("*.csv"):
            shutil.copy(f, self.ent / f.name)
        res = self.correr("2026-12-07")
        rep = self.sal / "reportes"
        oficina = (rep / "oficina.md").read_text(encoding="utf-8")
        self.assertIn("casos necesitan a la oficina", oficina)
        self.assertTrue(list((rep / "dependencias").glob("*.md")))
        self.assertIn("|", (rep / "estudiantes.md").read_text(encoding="utf-8"))
        self.assertEqual(res["resumen"]["liberados"], 1)


class NoFuncionales(Base):
    def test_RNF03_mil_solicitudes_en_menos_de_un_minuto(self):
        k = [KARDEX] + [f"N{i},Alumno {i},Ingeniería Industrial,8,{60 + i % 40},n{i}@x.mx\n" for i in range(1000)]
        s = ["fecha,control\n"] + [f"2026-01-{1 + i % 28:02d},N{i}\n" for i in range(1000)]
        r = ["fecha,control,periodo,horas,actividades\n"] + [f"2026-03-{1 + i % 28:02d},N{i},1,150,x\n" for i in range(1000)]
        self.archivos(kardex="".join(k), solicitudes="".join(s), reportes="".join(r),
                      programas="id,programa,dependencia,responsable,correo_responsable,cupo,carreras\nG,General,Dep,R,r@x.mx,2000,\n")
        inicio = time.time()
        res = self.correr("2026-04-30")
        self.assertLess(time.time() - inicio, 60)
        self.assertGreater(len(res["p2"]), 500)

    def test_RNF04_mismo_resultado_con_los_mismos_datos(self):
        for f in (FLUJO / "entrada").glob("*.csv"):
            shutil.copy(f, self.ent / f.name)
        self.correr("2026-12-07")
        uno = (self.sal / "3_liberacion" / "liberacion.csv").read_text(encoding="utf-8")
        shutil.rmtree(self.sal)
        self.correr("2026-12-07")
        self.assertEqual(uno, (self.sal / "3_liberacion" / "liberacion.csv").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
