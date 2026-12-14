<?php
/**
 * Per-request lookup of the FORM that applies to a product, shared by the
 * frontend classes that need it.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
use Blakol\Configurator\Database\Repository\AssignmentRepository;
use Blakol\Configurator\Domain\Form;
defined( 'ABSPATH' ) || exit;
final class FormsForProductResolver {
	private AssignmentRepository $assignments;
	private array $cache = [];
	public function __construct( AssignmentRepository $assignments ) {
		$this->assignments = $assignments;
	}
	public function resolve( int $product_id ): array {
		if ( $product_id <= 0 ) {
			return [];
		}
		if ( isset( $this->cache[ $product_id ] ) ) {
			return $this->cache[ $product_id ];
		}
		$hint = (string) get_post_meta( $product_id, '_blakol_cfw_active', true );
		if ( '0' === $hint ) {
			$this->cache[ $product_id ] = [];
			return $this->cache[ $product_id ];
		}
		$forms = $this->assignments->find_by_product( $product_id );
		if ( empty( $forms ) ) {
			$fallback_id = (int) apply_filters( 'blakol_cfw_resolver_fallback_product_id', 0, $product_id );
			if ( $fallback_id > 0 && $fallback_id !== $product_id ) {
				$forms = $this->assignments->find_by_product( $fallback_id );
			}
		}
		$winner = array_slice( $forms, 0, 1 );
		$this->cache[ $product_id ] = $winner;
		return $this->cache[ $product_id ];
	}
	public function might_apply( int $product_id ): bool {
		if ( $product_id <= 0 ) {
			return false;
		}
		if ( isset( $this->cache[ $product_id ] ) ) {
			return ! empty( $this->cache[ $product_id ] );
		}
		if ( has_filter( 'blakol_cfw_resolver_fallback_product_id' ) ) {
			return true;
		}
		$hint = (string) get_post_meta( $product_id, '_blakol_cfw_active', true );
		if ( '0' === $hint ) {
			return false;
		}
		$targets = $this->assignments->enabled_targets();
		if ( $targets['all'] || isset( $targets['product'][ $product_id ] ) ) {
			return true;
		}
		$taxonomies = [
			'category' => 'product_cat',
			'tag'      => 'product_tag',
		];
		foreach ( $taxonomies as $type => $taxonomy ) {
			if ( empty( $targets[ $type ] ) ) {
				continue;
			}
			$terms = get_the_terms( $product_id, $taxonomy );
			foreach ( is_array( $terms ) ? $terms : [] as $term ) {
				if ( isset( $targets[ $type ][ (int) $term->term_id ] ) ) {
					return true;
				}
			}
		}
		return false;
	}
	public function reset(): void {
		$this->cache = [];
	}
}
