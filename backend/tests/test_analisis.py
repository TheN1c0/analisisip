import unittest

from analisis import analizar

PAISES = {"200.1.1.1": "CL", "8.8.8.8": "US", "200.2.0.0": "CL", "200.2.0.255": "AR",
          "2800:300::1": "CL"}


def ver(texto):
    return [(r["root"], r["ip"], r["estado"], r["pais"]) for r in analizar(texto, PAISES.get)]


class AnalizarTest(unittest.TestCase):
    def test_tabla_de_excel_con_encabezado(self):
        self.assertEqual(ver("Nombre\tIP\r\nroot1\t200.1.1.1\r\nroot 2\t8.8.8.8\r\n"), [
            ("root1", "200.1.1.1", "chile", "CL"),
            ("root 2", "8.8.8.8", "fuera", "US"),
        ])

    def test_ip_primero_y_sin_nombre(self):
        self.assertEqual(ver("8.8.8.8\troot\n200.1.1.1"), [
            ("root", "8.8.8.8", "fuera", "US"),
            ("", "200.1.1.1", "chile", "CL"),
        ])

    def test_varias_ips_en_una_fila(self):
        self.assertEqual([r[1] for r in ver("a\t8.8.8.8, 200.1.1.1")], ["8.8.8.8", "200.1.1.1"])

    def test_puerto_e_ipv6(self):
        self.assertEqual([r[2] for r in ver("a\t8.8.8.8:443\nb\t2800:300::1")], ["fuera", "chile"])

    def test_privadas_y_desconocidas(self):
        self.assertEqual([r[2] for r in ver("a\t192.168.0.1\nb\t10.0.0.0/8\nc\t9.9.9.9")],
                         ["privada", "privada", "sin_datos"])

    def test_rango_que_cruza_paises_no_se_afirma(self):
        self.assertEqual(ver("a\t200.2.0.0/24")[0][2], "sin_datos")

    def test_las_filas_malas_no_desaparecen(self):
        self.assertEqual(ver("a\t300.1.1.1\nb\t\nc\t8888"), [
            ("a", "300.1.1.1", "invalida", None),
            ("b", "", "invalida", None),
            ("c · 8888", "", "invalida", None),
        ])

    def test_numero_de_fila_cuenta_las_vacias(self):
        self.assertEqual([r["fila"] for r in analizar("IP\n\n8.8.8.8", PAISES.get)], [3])


if __name__ == "__main__":
    unittest.main()
