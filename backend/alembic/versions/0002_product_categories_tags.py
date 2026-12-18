"""add category and tags to products

Revision ID: 0002_product_categories_tags
Revises: 0001_initial
Create Date: 2026-12-18 10:27:00
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_product_categories_tags"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("products", sa.Column("category", sa.String(length=64), nullable=False, server_default="Другое"))
    op.add_column("products", sa.Column("tags", sa.String(length=255), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("products", "tags")
    op.drop_column("products", "category")
