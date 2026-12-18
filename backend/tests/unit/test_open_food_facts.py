from infrastructure.gateways.open_food_facts import _parse_off_products


def test_parse_off_products_filters_invalid_and_deduplicates() -> None:
    raw = [
        {
            "code": "123",
            "product_name": "Йогурт греческий",
            "nutriments": {
                "energy-kcal_100g": 66,
                "proteins_100g": 8.0,
                "fat_100g": 2.0,
                "carbohydrates_100g": 4.0,
            },
        },
        {
            "code": "124",
            "product_name": "Йогурт греческий",
            "nutriments": {"energy-kcal_100g": 70},
        },
        {
            "code": "125",
            "product_name": "",
            "nutriments": {"energy-kcal_100g": 100},
        },
        {
            "code": "126",
            "product_name": "Вода без ккал",
            "nutriments": {},
        },
    ]

    parsed = _parse_off_products(raw, limit=10)
    assert len(parsed) == 1
    assert parsed[0].name == "Йогурт греческий"
    assert parsed[0].calories == 66.0
    assert parsed[0].protein == 8.0
