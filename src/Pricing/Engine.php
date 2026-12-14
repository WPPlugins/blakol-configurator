<?php
/**
 * Server-side pricing calculator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Pricing;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\Pricing\Rule\ContextualRule;
use Blakol\Configurator\Pricing\Rule\PricingRule;
defined( 'ABSPATH' ) || exit;
final class Engine {
	private array $rules = [];
	private array $extra_rules = [];
	public function __construct( PricingRule ...$rules ) {
		foreach ( $rules as $rule ) {
			$this->rules[ $rule->mode() ] = $rule;
		}
	}
	public function register_rule( ContextualRule $rule ): void {
		$this->extra_rules[ $rule->mode() ] = $rule;
	}
	public function has_rule( string $mode ): bool {
		return isset( $this->rules[ $mode ] ) || isset( $this->extra_rules[ $mode ] );
	}
	public function calculate( array $fields, array $values, float $base_price, int $quantity, array $context = [] ): array {
		$ctx  = new PricingContext(
			$values,
			$base_price,
			isset( $context['lineQuantity'] ) ? (int) $context['lineQuantity'] : $quantity,
			isset( $context['userRole'] ) ? (string) $context['userRole'] : '',
			isset( $context['currencyRate'] ) ? (float) $context['currencyRate'] : 1.0
		);
		$rate = $ctx->currency_rate();
		$addon     = 0.0;
		$breakdown = [];
		foreach ( $fields as $field ) {
			$pricing = $field->pricing();
			$mode    = is_array( $pricing ) && isset( $pricing['mode'] )
				? (string) $pricing['mode']
				: 'none';
			$value   = $values[ $field->field_key() ] ?? null;
			$contribution = 0.0;
			if ( is_array( $pricing ) && 'none' !== $mode ) {
				if ( isset( $this->rules[ $mode ] ) ) {
					$contribution = $this->price_single( $this->rules[ $mode ], $pricing, $value, $base_price, $quantity );
					if ( 'percentage' !== $mode ) {
						$contribution *= $rate;
					}
				} elseif ( isset( $this->extra_rules[ $mode ] ) ) {
					$contribution = $this->extra_rules[ $mode ]->contribute( $pricing, $value, $ctx ) * $rate;
				}
			}
			$contribution = (float) apply_filters(
				'blakol_cfw_field_price_contribution',
				$contribution,
				$field,
				$value,
				[
					'mode'      => $mode,
					'pricing'   => $pricing,
					'basePrice' => $base_price,
					'quantity'  => $quantity,
					'values'    => $values,
					'rate'      => $rate,
				]
			);
			if ( 0.0 === $contribution ) {
				continue;
			}
			$contribution = round( $contribution, 2 );
			$addon       += $contribution;
			$breakdown[]  = [
				'fieldKey' => $field->field_key(),
				'label'    => $field->label() ?? $field->field_key(),
				'amount'   => $contribution,
			];
		}
		$addon = round( $addon, 2 );
		$base  = round( $base_price, 2 );
		if ( $base + $addon < 0 ) {
			$breakdown = self::trim_discounts( $breakdown, round( -( $base + $addon ), 2 ) );
			$addon     = 0.0;
			foreach ( $breakdown as $row ) {
				$addon += (float) $row['amount'];
			}
			$addon = round( $addon, 2 );
		}
		return [
			'basePrice'  => $base,
			'addonPrice' => $addon,
			'totalPrice' => max( 0.0, round( $base + $addon, 2 ) ),
			'breakdown'  => $breakdown,
		];
	}
	private static function trim_discounts( array $breakdown, float $excess ): array {
		for ( $i = count( $breakdown ) - 1; $i >= 0 && $excess > 0; $i-- ) {
			$amount = (float) $breakdown[ $i ]['amount'];
			if ( $amount >= 0 ) {
				continue;
			}
			$taken                     = min( $excess, -$amount );
			$excess                    = round( $excess - $taken, 2 );
			$breakdown[ $i ]['amount'] = round( $amount + $taken, 2 );
		}
		$kept = [];
		foreach ( $breakdown as $row ) {
			if ( abs( (float) $row['amount'] ) >= 0.005 ) {
				$kept[] = $row;
			}
		}
		return $kept;
	}
	private function price_single( PricingRule $rule, array $pricing, $value, float $base_price, int $quantity ): float {
		if ( self::is_empty( $value ) ) {
			return 0.0;
		}
		$amount = isset( $pricing['amount'] ) ? (float) $pricing['amount'] : 0.0;
		return $rule->calculate( $amount, $base_price, $quantity );
	}
	private static function is_empty( $value ): bool {
		if ( null === $value ) {
			return true;
		}
		if ( false === $value ) {
			return true;
		}
		if ( is_string( $value ) && '' === trim( $value ) ) {
			return true;
		}
		if ( is_array( $value ) && 0 === count( $value ) ) {
			return true;
		}
		return false;
	}
}
