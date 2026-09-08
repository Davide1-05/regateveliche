"""add boat_name and fix telemetry float coords

Revision ID: 47fc42254896
Revises: a52074c33cc3
Create Date: 2026-09-08 06:18:35.330198

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel


# revision identifiers, used by Alembic.
revision: str = '47fc42254896'
down_revision: Union[str, Sequence[str], None] = 'a52074c33cc3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # 1. Aggiunta colonna boat_name (con server_default per non bloccare eventuali record già esistenti)
    op.add_column(
        'registrations',
        sa.Column(
            'boat_name',
            sqlmodel.sql.sqltypes.AutoString(),
            server_default='Senza Nome',
            nullable=False
        )
    )

    # 2. Conversione coordinate start_lines da VARCHAR a FLOAT con cast esplicito PostgreSQL
    op.alter_column(
        'start_lines', 'p1_latitude',
        existing_type=sa.VARCHAR(length=50),
        type_=sa.Float(),
        nullable=False,
        postgresql_using='p1_latitude::double precision'
    )
    op.alter_column(
        'start_lines', 'p1_longitude',
        existing_type=sa.VARCHAR(length=50),
        type_=sa.Float(),
        nullable=False,
        postgresql_using='p1_longitude::double precision'
    )
    op.alter_column(
        'start_lines', 'p2_latitude',
        existing_type=sa.VARCHAR(length=50),
        type_=sa.Float(),
        nullable=False,
        postgresql_using='p2_latitude::double precision'
    )
    op.alter_column(
        'start_lines', 'p2_longitude',
        existing_type=sa.VARCHAR(length=50),
        type_=sa.Float(),
        nullable=False,
        postgresql_using='p2_longitude::double precision'
    )

    # 3. Conversione coordinate telemetry_points da VARCHAR a FLOAT con cast esplicito PostgreSQL
    op.alter_column(
        'telemetry_points', 'latitude',
        existing_type=sa.VARCHAR(length=50),
        type_=sa.Float(),
        nullable=False,
        postgresql_using='latitude::double precision'
    )
    op.alter_column(
        'telemetry_points', 'longitude',
        existing_type=sa.VARCHAR(length=50),
        type_=sa.Float(),
        nullable=False,
        postgresql_using='longitude::double precision'
    )
    op.alter_column(
        'telemetry_points', 'altitude',
        existing_type=sa.VARCHAR(length=50),
        type_=sa.Float(),
        nullable=False,
        postgresql_using='altitude::double precision'
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.alter_column(
        'telemetry_points', 'altitude',
        existing_type=sa.Float(),
        type_=sa.VARCHAR(length=50),
        nullable=True,
        postgresql_using='altitude::varchar'
    )
    op.alter_column(
        'telemetry_points', 'longitude',
        existing_type=sa.Float(),
        type_=sa.VARCHAR(length=50),
        nullable=True,
        postgresql_using='longitude::varchar'
    )
    op.alter_column(
        'telemetry_points', 'latitude',
        existing_type=sa.Float(),
        type_=sa.VARCHAR(length=50),
        nullable=True,
        postgresql_using='latitude::varchar'
    )
    op.alter_column(
        'start_lines', 'p2_longitude',
        existing_type=sa.Float(),
        type_=sa.VARCHAR(length=50),
        nullable=True,
        postgresql_using='p2_longitude::varchar'
    )
    op.alter_column(
        'start_lines', 'p2_latitude',
        existing_type=sa.Float(),
        type_=sa.VARCHAR(length=50),
        nullable=True,
        postgresql_using='p2_latitude::varchar'
    )
    op.alter_column(
        'start_lines', 'p1_longitude',
        existing_type=sa.Float(),
        type_=sa.VARCHAR(length=50),
        nullable=True,
        postgresql_using='p1_longitude::varchar'
    )
    op.alter_column(
        'start_lines', 'p1_latitude',
        existing_type=sa.Float(),
        type_=sa.VARCHAR(length=50),
        nullable=True,
        postgresql_using='p1_latitude::varchar'
    )
    op.drop_column('registrations', 'boat_name')